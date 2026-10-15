
using System;
using System.Data;
using System.Linq;
using System.Text.RegularExpressions;
using System.Security.Claims;
using System.Threading.Tasks;

using HotelBooking.API.Data;
using HotelBooking.API.DTOs;
using HotelBooking.API.Models;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/bookings")]
public class BookingsController : ControllerBase
{
    private readonly HotelBookingDbContext _db;

    public BookingsController(HotelBookingDbContext db)
    {
        _db = db;
    }

    // Các trạng thái đang giữ chỗ
    private static readonly string[] ActiveStatuses =
    {
        "Pending",
        "Confirmed",
        "CheckedIn"
    };

    // Gọi trong transaction, sau khi đã khóa loại phòng.
    // Chỉ hoàn lượt đang Reserved; không tự hoàn tiền cho đơn Paid.
    private async Task ReleaseVoucherReservationAsync(int bookingId)
    {
        var usage = await _db.VoucherUsages
            .AsNoTracking()
            .Where(u => u.BookingId == bookingId && u.Status == "Reserved")
            .Select(u => new { u.Id, u.VoucherId })
            .FirstOrDefaultAsync();

        if (usage == null) return;

        int changed = await _db.VoucherUsages
            .Where(u => u.Id == usage.Id && u.Status == "Reserved")
            .ExecuteUpdateAsync(x => x
                .SetProperty(u => u.Status, "Released")
                .SetProperty(u => u.ReleasedAt, DateTime.Now));

        if (changed != 1)
            throw new InvalidOperationException("Không thể giải phóng voucher.");

        int updated = await _db.Vouchers
            .Where(v => v.Id == usage.VoucherId && v.ReservedCount > 0)
            .ExecuteUpdateAsync(x => x
                .SetProperty(v => v.ReservedCount, v => v.ReservedCount - 1));

        if (updated != 1)
            throw new InvalidOperationException("Số lượt voucher không đồng bộ.");
    }

    private async Task LockRoomTypeAsync(int roomTypeId)
    {
        var resource = $"HotelBooking:RoomType:{roomTypeId}";
        await _db.Database.ExecuteSqlInterpolatedAsync($@"
            DECLARE @result INT;
            EXEC @result = sys.sp_getapplock
                @Resource = {resource}, @LockMode = 'Exclusive',
                @LockOwner = 'Transaction', @LockTimeout = 10000;
            IF @result < 0 THROW 51000, 'Khong the khoa loai phong.', 1;
        ");
    }

    // =========================================
    // 1. KIỂM TRA PHÒNG TRỐNG
    // GET /api/bookings/availability
    // =========================================

    [HttpGet("availability")]
    [AllowAnonymous]
    public async Task<IActionResult> CheckAvailability(
        [FromQuery] int roomTypeId,
        [FromQuery] DateOnly checkIn,
        [FromQuery] DateOnly checkOut,
        [FromQuery] int guests = 1)
    {
        if (roomTypeId <= 0)
        {
            return BadRequest(new
            {
                message = "Loại phòng không hợp lệ."
            });
        }

        if (checkIn < DateOnly.FromDateTime(DateTime.Today))
        {
            return BadRequest(new
            {
                message = "Ngày nhận phòng không được ở quá khứ."
            });
        }

        if (checkOut <= checkIn)
        {
            return BadRequest(new
            {
                message = "Ngày trả phòng phải sau ngày nhận phòng."
            });
        }

        var roomType = await _db.RoomTypes
            .AsNoTracking()
            .FirstOrDefaultAsync(r => r.Id == roomTypeId);

        if (roomType == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy loại phòng."
            });
        }

        if (guests < 1 || guests > roomType.Capacity)
        {
            return BadRequest(new
            {
                message =
                    $"Loại phòng này chỉ hỗ trợ tối đa {roomType.Capacity} khách."
            });
        }

        var totalRooms = await _db.Rooms
            .CountAsync(r =>
                r.RoomTypeId == roomTypeId &&
                r.Status == "Available");

        var reservedRooms = await _db.Bookings
            .CountAsync(b =>
                b.RoomTypeId == roomTypeId &&
                ActiveStatuses.Contains(b.Status) &&
                b.CheckIn < checkOut &&
                b.CheckOut > checkIn);

        var availableRooms = Math.Max(
            0,
            totalRooms - reservedRooms
        );

        int nights =
            checkOut.DayNumber - checkIn.DayNumber;

        decimal totalAmount =
            nights * roomType.Price;

        return Ok(new
        {
            roomTypeId = roomType.Id,
            roomTypeName = roomType.Name,
            checkIn,
            checkOut,
            guests,
            nights,
            pricePerNight = roomType.Price,
            totalAmount,
            totalRooms,
            reservedRooms,
            availableRooms,
            isAvailable = availableRooms > 0
        });
    }

    // =========================================
    // 2. ĐẶT PHÒNG KHÔNG CẦN ĐĂNG NHẬP
    // POST /api/bookings
    //
    // Không đăng nhập: UserId = NULL
    // Customer đăng nhập: UserId = JWT UserId
    // =========================================

    [HttpPost]
    [AllowAnonymous]
    public async Task<IActionResult> CreateBooking(
        [FromBody] CreateBookingRequest request)
    {
        // -------------------------------------
        // A. XÁC ĐỊNH NGƯỜI ĐẶT
        // -------------------------------------

        int? userId = null;

        if (User.Identity?.IsAuthenticated == true)
        {
            // Chỉ Customer mới được đặt phòng.
            // Admin và Staff phải dùng chức năng quản lý.
            if (!User.IsInRole("Customer"))
            {
                return Forbid();
            }

            var userIdText = User.FindFirstValue(
                ClaimTypes.NameIdentifier
            );

            if (!int.TryParse(
                userIdText,
                out int authenticatedUserId
            ))
            {
                return Unauthorized(new
                {
                    message =
                        "Phiên đăng nhập không hợp lệ."
                });
            }

            userId = authenticatedUserId;
        }

        // Backend luôn xác thực phương thức; không tự suy đoán cho đơn mới.
        if (request.PaymentMethod != "PayOS" && request.PaymentMethod != "AtHotel")
            return BadRequest(new { message = "Hình thức thanh toán không hợp lệ." });

        // -------------------------------------
        // B. KIỂM TRA THÔNG TIN LIÊN HỆ
        // -------------------------------------

        string guestFullName =
            (request.GuestFullName ?? "").Trim();

        string guestPhone =
            (request.GuestPhone ?? "").Trim();

        if (guestFullName.Length < 2 ||
            guestFullName.Length > 150)
        {
            return BadRequest(new
            {
                message =
                    "Họ tên người đặt phải từ 2 đến 150 ký tự."
            });
        }

        if (!System.Text.RegularExpressions.Regex.IsMatch(
            guestPhone,
            @"^0[0-9]{9}$"
        ))
        {
            return BadRequest(new
            {
                message =
                    "Số điện thoại phải có 10 chữ số và bắt đầu bằng 0."
            });
        }

        // -------------------------------------
        // C. KIỂM TRA NGÀY VÀ SỐ KHÁCH
        // -------------------------------------

        if (request.RoomTypeId <= 0)
        {
            return BadRequest(new
            {
                message = "Loại phòng không hợp lệ."
            });
        }

        var today =
            DateOnly.FromDateTime(DateTime.Today);

        if (request.CheckIn < today)
        {
            return BadRequest(new
            {
                message =
                    "Ngày nhận phòng không được ở quá khứ."
            });
        }

        if (request.CheckOut <= request.CheckIn)
        {
            return BadRequest(new
            {
                message =
                    "Ngày trả phòng phải sau ngày nhận phòng."
            });
        }

        // -------------------------------------
        // D. TẠO TRANSACTION VÀ KHÓA LOẠI PHÒNG
        // -------------------------------------

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted
            );

        var lockName =
            $"HotelBooking:RoomType:{request.RoomTypeId}";

        await _db.Database.ExecuteSqlInterpolatedAsync($@"
            DECLARE @lockResult INT;

            EXEC @lockResult = sys.sp_getapplock
                @Resource = {lockName},
                @LockMode = 'Exclusive',
                @LockOwner = 'Transaction',
                @LockTimeout = 10000;

            IF @lockResult < 0
                THROW 51000,
                    'Khong the khoa loai phong. Vui long thu lai.',
                    1;
        ");

        // -------------------------------------
        // E. KIỂM TRA LOẠI PHÒNG
        // -------------------------------------

        var roomType = await _db.RoomTypes
            .AsNoTracking()
            .FirstOrDefaultAsync(
                r => r.Id == request.RoomTypeId
            );

        if (roomType == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy loại phòng."
            });
        }

        if (request.Guests < 1 ||
            request.Guests > roomType.Capacity)
        {
            return BadRequest(new
            {
                message =
                    $"Loại phòng này chỉ hỗ trợ tối đa {roomType.Capacity} khách."
            });
        }

        // -------------------------------------
        // F. KIỂM TRA SỐ PHÒNG CÒN TRỐNG
        // -------------------------------------

        var totalRooms = await _db.Rooms
            .CountAsync(r =>
                r.RoomTypeId == request.RoomTypeId &&
                r.Status == "Available");

        var reservedRooms = await _db.Bookings
            .CountAsync(b =>
                b.RoomTypeId == request.RoomTypeId &&
                ActiveStatuses.Contains(b.Status) &&
                b.CheckIn < request.CheckOut &&
                b.CheckOut > request.CheckIn);

        if (totalRooms - reservedRooms <= 0)
        {
            return Conflict(new
            {
                message =
                    "Loại phòng này đã hết chỗ trong khoảng ngày bạn chọn."
            });
        }

        // -------------------------------------
        // G. TÍNH GIÁ VÀ GIỮ LƯỢT VOUCHER
        // -------------------------------------
        int nights = request.CheckOut.DayNumber - request.CheckIn.DayNumber;
        decimal originalAmount = nights * roomType.Price;
        decimal discountAmount = 0m;
        int? voucherId = null;
        string? voucherCode = string.IsNullOrWhiteSpace(request.VoucherCode)
            ? null : request.VoucherCode.Trim().ToUpperInvariant();

        // Mọi tính toán phải nằm trong transaction; validate chỉ là xem trước.
        if (voucherCode != null)
        {
            if (!Regex.IsMatch(voucherCode, @"^[A-Z0-9_-]{3,50}$"))
                return BadRequest(new { message = "Mã voucher không hợp lệ." });

            var now = DateTime.Now;
            var voucher = await _db.Vouchers.AsNoTracking()
                .FirstOrDefaultAsync(v => v.Code == voucherCode);

            if (voucher == null || !voucher.IsActive ||
                now < voucher.StartAt || now > voucher.EndAt ||
                originalAmount < voucher.MinOrderAmount)
                return BadRequest(new { message = "Voucher không tồn tại hoặc chưa đủ điều kiện sử dụng." });

            if (voucher.DiscountType == "Percentage" &&
                voucher.DiscountValue > 0 && voucher.DiscountValue <= 100)
                discountAmount = originalAmount * voucher.DiscountValue / 100m;
            else if (voucher.DiscountType == "Fixed" && voucher.DiscountValue > 0)
                discountAmount = voucher.DiscountValue;
            else
                return BadRequest(new { message = "Cấu hình giảm giá không hợp lệ." });

            discountAmount = Math.Round(discountAmount, 0, MidpointRounding.AwayFromZero);
            if (voucher.MaxDiscountAmount.HasValue)
                discountAmount = Math.Min(discountAmount, voucher.MaxDiscountAmount.Value);
            discountAmount = Math.Min(discountAmount, originalAmount);

            // Bảo đảm không vượt UsageLimit kể cả khi nhiều khách đặt cùng lúc.
            // SQL Server khóa hàng được cập nhật tới khi transaction commit.
            int reserved = await _db.Vouchers
                .Where(v => v.Id == voucher.Id && v.IsActive &&
                    v.StartAt <= now && v.EndAt >= now &&
                    (v.UsageLimit == null ||
                     v.UsedCount + v.ReservedCount < v.UsageLimit))
                .ExecuteUpdateAsync(x => x
                    .SetProperty(v => v.ReservedCount, v => v.ReservedCount + 1));

            if (reserved != 1)
                return Conflict(new { message = "Voucher đã hết lượt hoặc vừa thay đổi." });

            voucherId = voucher.Id;
        }

        decimal totalAmount = originalAmount - discountAmount;
        // payOS yêu cầu khoản thanh toán dương; voucher giảm 100% cần luồng riêng.
        if (totalAmount <= 0)
            return BadRequest(new { message = "Chưa hỗ trợ voucher giảm toàn bộ giá trị đơn." });

        // -------------------------------------
        // H. TẠO ĐƠN + VOUCHER USAGE
        // -------------------------------------
        var booking = new Booking
        {
            UserId = userId,
            GuestFullName = guestFullName,
            GuestPhone = guestPhone,
            RoomTypeId = request.RoomTypeId,
            RoomId = null,
            CheckIn = request.CheckIn,
            CheckOut = request.CheckOut,
            Guests = request.Guests,
            OriginalAmount = originalAmount,
            DiscountAmount = discountAmount,
            VoucherId = voucherId,
            TotalAmount = totalAmount,
            PaymentMethod = request.PaymentMethod,
            Status = "Pending",
            CreatedAt = DateTime.Now,
            ActualCheckOutAt = null
        };

        _db.Bookings.Add(booking);
        await _db.SaveChangesAsync();

        if (voucherId.HasValue)
        {
            _db.VoucherUsages.Add(new VoucherUsage
            {
                VoucherId = voucherId.Value,
                BookingId = booking.Id,
                UserId = userId,
                DiscountAmount = discountAmount,
                Status = "Reserved",
                CreatedAt = DateTime.Now
            });
            await _db.SaveChangesAsync();
        }

        await transaction.CommitAsync();

        // -------------------------------------
        // I. TRẢ VỀ MÃ ĐẶT PHÒNG
        // -------------------------------------

        return StatusCode(201, new
        {
            message =
                "Đặt phòng thành công. Đơn đang chờ xác nhận.",

            booking = new
            {
                booking.Id,
                booking.UserId,

                booking.GuestFullName,
                booking.GuestPhone,

                booking.RoomTypeId,
                roomTypeName = roomType.Name,

                booking.RoomId,
                booking.CheckIn,
                booking.CheckOut,
                booking.Guests,

                nights,
                pricePerNight = roomType.Price,
                booking.OriginalAmount,
                booking.DiscountAmount,
                booking.VoucherId,
                booking.TotalAmount,
                booking.PaymentMethod,

                booking.Status,
                booking.CreatedAt
            }
        });
    }

    // =========================================
    // 3. CUSTOMER ĐĂNG NHẬP XEM ĐƠN CỦA MÌNH
    // GET /api/bookings/my
    // =========================================

    [HttpGet("my")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> GetMyBookings()
    {
        var userIdText =
            User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(userIdText, out int userId))
        {
            return Unauthorized(new
            {
                message =
                    "Phiên đăng nhập không hợp lệ."
            });
        }

        var bookings = await _db.Bookings
            .AsNoTracking()
            .Where(b => b.UserId == userId)
            .OrderByDescending(b => b.CreatedAt)
            .Select(b => new
            {
                b.Id,
                b.UserId,

                b.GuestFullName,
                b.GuestPhone,

                b.RoomTypeId,
                roomTypeName = b.RoomType.Name,

                b.RoomId,
                roomNumber = b.Room != null
                    ? b.Room.RoomNumber
                    : null,

                b.CheckIn,
                b.CheckOut,
                b.Guests,
                b.OriginalAmount,
                b.DiscountAmount,
                b.VoucherId,
                b.TotalAmount,
                b.PaymentMethod,
                b.Status,
                b.CreatedAt,
                b.ActualCheckOutAt
            })
            .ToListAsync();

        return Ok(bookings);
    }

    // =========================================
    // 4. CUSTOMER TỰ HỦY ĐƠN PENDING
    // PATCH /api/bookings/{id}/cancel
    // =========================================

    [HttpPatch("{id:int}/cancel")]
    [Authorize(Roles = "Customer")]
    public async Task<IActionResult> CancelMyBooking(int id)
    {
        var userIdText =
            User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(userIdText, out int userId))
        {
            return Unauthorized(new
            {
                message =
                    "Phiên đăng nhập không hợp lệ."
            });
        }

        if (id <= 0)
        {
            return BadRequest(new
            {
                message =
                    "Mã đơn đặt phòng không hợp lệ."
            });
        }

        var info = await _db.Bookings.AsNoTracking()
            .Where(b => b.Id == id && b.UserId == userId)
            .Select(b => new { b.RoomTypeId })
            .FirstOrDefaultAsync();

        if (info == null)
            return NotFound(new { message = "Không tìm thấy đơn đặt phòng của bạn." });

        await using (var tx = await _db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted))
        {
            await LockRoomTypeAsync(info.RoomTypeId);

            var current = await _db.Bookings
                .FirstOrDefaultAsync(b => b.Id == id && b.UserId == userId);

            if (current != null && current.Status == "Pending")
            {
                if (await _db.Payments.AnyAsync(p => p.BookingId == id && p.Status == "Paid"))
                    return Conflict(new { message = "Đơn đã thanh toán; vui lòng liên hệ khách sạn để xử lý hoàn tiền." });

                current.Status = "Cancelled";
                current.RoomId = null;
                await ReleaseVoucherReservationAsync(id);
                await _db.SaveChangesAsync();
                await tx.CommitAsync();

                return Ok(new { message = "Hủy đặt phòng thành công.", bookingId = id, status = "Cancelled" });
            }
        }

        // Không tiết lộ đơn của người khác.
        var booking = await _db.Bookings
            .AsNoTracking()
            .Where(b =>
                b.Id == id &&
                b.UserId == userId)
            .Select(b => new
            {
                b.Id,
                b.Status
            })
            .FirstOrDefaultAsync();

        if (booking == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng của bạn."
            });
        }

        return Conflict(new
        {
            message =
                booking.Status == "Cancelled"
                    ? "Đơn đặt phòng này đã được hủy trước đó."
                    : "Chỉ có thể hủy đơn đang chờ xác nhận.",

            bookingId = booking.Id,
            currentStatus = booking.Status
        });
    }

// =========================================
// 5. TRA CỨU ĐƠN KHÔNG CẦN ĐĂNG NHẬP
// POST /api/bookings/lookup
// =========================================

[HttpPost("lookup")]
[AllowAnonymous]
[EnableRateLimiting("BookingPublic")]
public async Task<IActionResult> LookupBooking(
    [FromBody] LookupBookingRequest request)
{
    // Chuẩn hóa số điện thoại
    string phone = (request.GuestPhone ?? "").Trim();

    // Kiểm tra cả mã đơn và số điện thoại
    if (request.BookingId <= 0 ||
        !System.Text.RegularExpressions.Regex.IsMatch(
            phone,
            @"^0[0-9]{9}$"))
    {
        return BadRequest(new
        {
            message = "Thông tin tra cứu không hợp lệ."
        });
    }

    // Mã đơn và số điện thoại phải cùng khớp
    var booking = await _db.Bookings
        .AsNoTracking()
        .Where(b =>
            b.Id == request.BookingId &&
            b.GuestPhone == phone)
        .Select(b => new
        {
            b.Id,
            b.GuestFullName,

            b.RoomTypeId,
            roomTypeName = b.RoomType.Name,

            b.RoomId,
            roomNumber = b.Room != null
                ? b.Room.RoomNumber
                : null,

            b.CheckIn,
            b.CheckOut,
            b.Guests,
            b.OriginalAmount,
            b.DiscountAmount,
            b.VoucherId,
            b.TotalAmount,
            b.Status,
            b.CreatedAt,
            b.CancellationRequestedAt,
            b.CancellationReason,
            b.CancellationReviewStatus,
            b.CancellationReviewedAt,
            cancellationRequestPending =
                b.Status == "Confirmed" &&
                b.CancellationReviewStatus == "Pending"
        })
        .FirstOrDefaultAsync();

    if (booking == null)
    {
        // Không cho biết mã đơn hay số điện thoại sai
        return NotFound(new
        {
            message =
                "Không tìm thấy đơn đặt phòng phù hợp " +
                "với mã đơn và số điện thoại đã nhập."
        });
    }

    return Ok(new
    {
        message = "Tra cứu đặt phòng thành công.",
        booking
    });
}

// =========================================
// 6. KHÁCH VÃNG LAI YÊU CẦU HỦY
// POST /api/bookings/lookup/cancel-request
// =========================================

[HttpPost("lookup/cancel-request")]
[AllowAnonymous]
[EnableRateLimiting("BookingPublic")]
public async Task<IActionResult> RequestCancelByLookup(
    [FromBody] CancelBookingLookupRequest request)
{
    string phone = (request.GuestPhone ?? "").Trim();
    string? reason = string.IsNullOrWhiteSpace(request.Reason)
        ? null
        : request.Reason.Trim();

    if (request.BookingId <= 0 ||
        !System.Text.RegularExpressions.Regex.IsMatch(
            phone,
            @"^0[0-9]{9}$"))
    {
        return BadRequest(new
        {
            message = "Thông tin yêu cầu hủy không hợp lệ."
        });
    }

    if (reason?.Length > 500)
    {
        return BadRequest(new
        {
            message = "Lý do hủy không được vượt quá 500 ký tự."
        });
    }

    // =====================================
    // 1. KIỂM TRA MÃ ĐƠN VÀ SỐ ĐIỆN THOẠI
    // =====================================

    var booking = await _db.Bookings
        .AsNoTracking()
        .Where(b =>
            b.Id == request.BookingId &&
            b.GuestPhone == phone)
        .Select(b => new
        {
            b.Id,
            b.Status,
            b.CancellationRequestedAt,
            b.CancellationReviewStatus
        })
        .FirstOrDefaultAsync();

    if (booking == null)
    {
        // Không tiết lộ mã đơn hay số điện thoại sai.
        return NotFound(new
        {
            message =
                "Không tìm thấy đơn đặt phòng phù hợp " +
                "với mã đơn và số điện thoại đã nhập."
        });
    }

    // =====================================
    // 2. ĐƠN PENDING: HỦY NGAY
    // =====================================

    if (booking.Status == "Pending")
    {
        var info = await _db.Bookings.AsNoTracking()
            .Where(b => b.Id == request.BookingId && b.GuestPhone == phone)
            .Select(b => new { b.RoomTypeId })
            .FirstOrDefaultAsync();

        if (info == null)
            return NotFound(new { message = "Không tìm thấy đơn đặt phòng phù hợp." });

        await using var tx = await _db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted);
        await LockRoomTypeAsync(info.RoomTypeId);

        var current = await _db.Bookings
            .FirstOrDefaultAsync(b => b.Id == request.BookingId && b.GuestPhone == phone);

        if (current == null || current.Status != "Pending")
            return Conflict(new { message = "Trạng thái đơn vừa thay đổi. Vui lòng tra cứu lại." });

        if (await _db.Payments.AnyAsync(p =>
            p.BookingId == current.Id && p.Status == "Paid"))
            return Conflict(new { message = "Đơn đã thanh toán; vui lòng liên hệ khách sạn để xử lý hoàn tiền." });

        current.Status = "Cancelled";
        current.RoomId = null;
        current.CancellationRequestedAt = DateTime.Now;
        current.CancellationReason = reason;
        current.CancellationReviewStatus = "Approved";
        current.CancellationReviewedAt = null;
        await ReleaseVoucherReservationAsync(current.Id);
        await _db.SaveChangesAsync();
        await tx.CommitAsync();

        return Ok(new
        {
            message = "Đã hủy đặt phòng thành công.",
            bookingId = current.Id,
            status = "Cancelled",
            cancellationReviewStatus = "Approved",
            cancellationRequestPending = false
        });
    }

    // =====================================
    // 3. ĐƠN CONFIRMED: GỬI YÊU CẦU HỦY
    // =====================================

    if (booking.Status == "Confirmed")
    {
        // Không cho tạo yêu cầu mới nếu yêu cầu cũ
        // đang chờ duyệt hoặc đã bị từ chối.
        if (booking.CancellationReviewStatus == "Pending")
        {
            return Conflict(new
            {
                message = "Đơn này đã có yêu cầu hủy đang chờ xử lý."
            });
        }

        if (booking.CancellationReviewStatus == "Rejected")
        {
            return Conflict(new
            {
                message = "Yêu cầu hủy trước đó đã bị từ chối. Vui lòng liên hệ khách sạn."
            });
        }

        if (booking.CancellationRequestedAt != null ||
            booking.CancellationReviewStatus != null)
        {
            return Conflict(new
            {
                message = "Đơn đã có lịch sử yêu cầu hủy. Vui lòng liên hệ khách sạn."
            });
        }

        // Cập nhật có điều kiện: chỉ nhận yêu cầu đầu tiên.
        int affected = await _db.Bookings
            .Where(b =>
                b.Id == request.BookingId &&
                b.GuestPhone == phone &&
                b.Status == "Confirmed" &&
                b.CancellationRequestedAt == null &&
                b.CancellationReviewStatus == null)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(
                    b => b.CancellationRequestedAt,
                    DateTime.Now
                )
                .SetProperty(
                    b => b.CancellationReason,
                    reason
                )
                .SetProperty(
                    b => b.CancellationReviewStatus,
                    "Pending"
                )
                .SetProperty(
                    b => b.CancellationReviewedAt,
                    (DateTime?)null
                )
            );

        if (affected == 1)
        {
            return Ok(new
            {
                message = "Đã gửi yêu cầu hủy. Vui lòng chờ khách sạn xem xét.",
                bookingId = request.BookingId,
                status = "Confirmed",
                cancellationReviewStatus = "Pending",
                cancellationRequestPending = true
            });
        }

        return Conflict(new
        {
            message = "Đơn đã có yêu cầu hủy hoặc trạng thái vừa thay đổi. Vui lòng tra cứu lại."
        });
    }

    // =====================================
    // 4. CÁC TRẠNG THÁI KHÁC
    // =====================================

    if (booking.Status == "Cancelled")
    {
        return Conflict(new
        {
            message = "Đơn đặt phòng này đã được hủy."
        });
    }

    if (booking.Status == "CheckedIn")
    {
        return Conflict(new
        {
            message =
                "Khách đã nhận phòng. " +
                "Vui lòng liên hệ lễ tân để được hỗ trợ."
        });
    }

    if (booking.Status == "CheckedOut")
    {
        return Conflict(new
        {
            message =
                "Đơn đã hoàn thành, không thể yêu cầu hủy."
        });
    }

    return Conflict(new
    {
        message =
            "Trạng thái đơn không cho phép yêu cầu hủy."
    });
}

}