
using System;
using System.Data;
using System.Linq;
using System.Threading.Tasks;

using HotelBooking.API.Data;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/bookings")]
[Authorize(Roles = "Admin,Staff")]
public class AdminBookingsController : ControllerBase
{
    private readonly HotelBookingDbContext _db;

    public AdminBookingsController(
        HotelBookingDbContext db)
    {
        _db = db;
    }

    // ==========================================
    // KHÓA LOẠI PHÒNG TRONG TRANSACTION
    //
    // SQL SERVER:
    // sys.sp_getapplock
    //
    // POSTGRESQL:
    // pg_advisory_xact_lock
    //
    // QUAN TRỌNG:
    // Phải dùng cùng tên resource và cách
    // tính khóa như BookingsController.
    // ==========================================

    private async Task LockRoomTypeAsync(int roomTypeId)
    {
        if (roomTypeId <= 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(roomTypeId));
        }

        if (_db.Database.CurrentTransaction == null)
        {
            throw new InvalidOperationException(
                "Phải mở transaction trước khi khóa loại phòng.");
        }

        string lockName =
            $"HotelBooking:RoomType:{roomTypeId}";

        if (_db.Database.IsNpgsql())
        {
            // Chỉ áp dụng trong transaction
            // PostgreSQL hiện tại.
            await _db.Database.ExecuteSqlRawAsync(
                "SET LOCAL lock_timeout = '10s';");

            // PHẢI GIỐNG BookingsController:
            // cùng tên resource, cùng seed 0.
            await _db.Database.ExecuteSqlInterpolatedAsync($@"
                SELECT pg_advisory_xact_lock(
                    hashtextextended({lockName}, 0)
                );
            ");

            return;
        }

        if (_db.Database.IsSqlServer())
        {
            await _db.Database.ExecuteSqlInterpolatedAsync($@"
                DECLARE @lockResult INT;

                EXEC @lockResult = sys.sp_getapplock
                    @Resource = {lockName},
                    @LockMode = 'Exclusive',
                    @LockOwner = 'Transaction',
                    @LockTimeout = 10000;

                IF @lockResult < 0
                    THROW 51000,
                        'Khong the khoa loai phong.',
                        1;
            ");

            return;
        }

        throw new NotSupportedException(
            "Database provider không được hỗ trợ.");
    }

    // ==========================================
    // 1. ADMIN / STAFF XEM DANH SÁCH ĐƠN
    //
    // GET /api/bookings/admin
    //
    // Giữ các trường Frontend đang sử dụng:
    // - PaymentMethod
    // - paymentStatus
    // - paidAt
    // - paidAmount
    // - payOSOrderCode
    // - providerReference
    // ==========================================

    [HttpGet("admin")]
    public async Task<IActionResult> GetAllBookings(
        [FromQuery] string? status)
    {
        var query = _db.Bookings
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(status))
        {
            query = query.Where(
                b => b.Status == status);
        }

        var bookings = await query
            .OrderByDescending(b => b.CreatedAt)
            .ThenByDescending(b => b.Id)
            .Select(b => new
            {
                b.Id,
                b.UserId,

                customerName =
                    b.GuestFullName ??
                    (
                        b.User != null
                            ? b.User.FullName
                            : "Khách vãng lai"
                    ),

                customerEmail =
                    b.User != null
                        ? b.User.Email
                        : null,

                guestFullName = b.GuestFullName,
                guestPhone = b.GuestPhone,

                b.RoomTypeId,
                roomTypeName = b.RoomType.Name,

                b.RoomId,

                roomNumber =
                    b.Room != null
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

                // Ưu tiên trạng thái Paid.
                // Nếu chưa Paid, lấy trạng thái
                // của giao dịch mới nhất.

                paymentStatus =
                    _db.Payments.Any(p =>
                        p.BookingId == b.Id &&
                        p.Status == "Paid")
                        ? "Paid"
                        : (
                            _db.Payments
                                .Where(p =>
                                    p.BookingId == b.Id)
                                .OrderByDescending(
                                    p => p.Id)
                                .Select(p => p.Status)
                                .FirstOrDefault()
                            ?? "Unpaid"
                        ),

                paidAt = _db.Payments
                    .Where(p =>
                        p.BookingId == b.Id &&
                        p.Status == "Paid")
                    .OrderByDescending(p => p.PaidAt)
                    .Select(p => p.PaidAt)
                    .FirstOrDefault(),

                paidAmount = _db.Payments
                    .Where(p =>
                        p.BookingId == b.Id &&
                        p.Status == "Paid")
                    .OrderByDescending(p => p.PaidAt)
                    .Select(p => p.Amount)
                    .FirstOrDefault(),

                payOSOrderCode = _db.Payments
                    .Where(p =>
                        p.BookingId == b.Id &&
                        p.Status == "Paid" &&
                        p.Provider == "PayOS")
                    .OrderByDescending(p => p.PaidAt)
                    .Select(p => p.PayOSOrderCode)
                    .FirstOrDefault(),

                providerReference = _db.Payments
                    .Where(p =>
                        p.BookingId == b.Id &&
                        p.Status == "Paid")
                    .OrderByDescending(p => p.PaidAt)
                    .Select(p => p.ProviderReference)
                    .FirstOrDefault(),

                b.Status,
                b.CreatedAt,
                b.ActualCheckOutAt,

                b.CancellationRequestedAt,
                b.CancellationReason,
                b.CancellationReviewStatus,
                b.CancellationReviewedAt,

                cancellationRequestPending =
                    b.Status == "Confirmed" &&
                    b.CancellationReviewStatus == "Pending"
            })
            .ToListAsync();

        return Ok(bookings);
    }

    // ==========================================
    // 2. XÁC NHẬN VÀ PHÂN PHÒNG
    //
    // PATCH /api/bookings/{id}/confirm
    // ==========================================

    [HttpPatch("{id:int}/confirm")]
    public async Task<IActionResult> ConfirmBooking(int id)
    {
        var bookingInfo = await _db.Bookings
            .AsNoTracking()
            .Where(b => b.Id == id)
            .Select(b => new
            {
                b.RoomTypeId
            })
            .FirstOrDefaultAsync();

        if (bookingInfo == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockRoomTypeAsync(
            bookingInfo.RoomTypeId);

        // Đọc lại booking sau khi khóa.

        var booking = await _db.Bookings
            .FirstOrDefaultAsync(b => b.Id == id);

        if (booking == null)
        {
            return NotFound(new
            {
                message =
                    "Đơn đặt phòng không tồn tại."
            });
        }

        if (booking.Status != "Pending")
        {
            return BadRequest(new
            {
                message =
                    "Chỉ có thể xác nhận đơn Pending."
            });
        }

        // Chỉ phân phòng:
        // - Đúng loại phòng
        // - Trạng thái Available
        // - Không trùng ngày lưu trú với
        //   đơn Confirmed hoặc CheckedIn

        var availableRoom = await _db.Rooms
            .AsNoTracking()
            .Where(r =>
                r.RoomTypeId == booking.RoomTypeId &&
                r.Status == "Available" &&
                !_db.Bookings.Any(b =>
                    b.Id != booking.Id &&
                    b.RoomId == r.Id &&
                    (
                        b.Status == "Confirmed" ||
                        b.Status == "CheckedIn"
                    ) &&
                    b.CheckIn < booking.CheckOut &&
                    b.CheckOut > booking.CheckIn
                ))
            .OrderBy(r => r.RoomNumber)
            .FirstOrDefaultAsync();

        if (availableRoom == null)
        {
            return Conflict(new
            {
                message =
                    "Không còn phòng vật lý phù hợp " +
                    "trong khoảng ngày đặt. " +
                    "Vui lòng kiểm tra lịch phòng."
            });
        }

        booking.RoomId = availableRoom.Id;
        booking.Status = "Confirmed";

        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            message =
                "Xác nhận đặt phòng thành công.",

            bookingId = booking.Id,
            roomId = availableRoom.Id,
            roomNumber = availableRoom.RoomNumber,
            roomTypeId = booking.RoomTypeId,
            status = booking.Status,
            booking.CheckIn,
            booking.CheckOut
        });
    }

    // ==========================================
    // 3. ADMIN / STAFF NHẬN PHÒNG
    //
    // PATCH /api/bookings/{id}/checkin
    // ==========================================

    [HttpPatch("{id:int}/checkin")]
    public async Task<IActionResult> CheckIn(int id)
    {
        var bookingInfo = await _db.Bookings
            .AsNoTracking()
            .Where(b => b.Id == id)
            .Select(b => new
            {
                b.RoomTypeId
            })
            .FirstOrDefaultAsync();

        if (bookingInfo == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockRoomTypeAsync(
            bookingInfo.RoomTypeId);

        var booking = await _db.Bookings
            .Include(b => b.Room)
            .FirstOrDefaultAsync(b => b.Id == id);

        if (booking == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        if (booking.Status != "Confirmed")
        {
            return BadRequest(new
            {
                message =
                    "Chỉ có thể nhận phòng cho đơn đã xác nhận."
            });
        }

        if (booking.CancellationReviewStatus ==
            "Pending")
        {
            return Conflict(new
            {
                message =
                    "Đơn đang có yêu cầu hủy chờ xét duyệt. " +
                    "Vui lòng xử lý yêu cầu hủy trước khi nhận phòng."
            });
        }

        if (booking.RoomId == null ||
            booking.Room == null)
        {
            return BadRequest(new
            {
                message =
                    "Đơn chưa được phân phòng."
            });
        }

        if (booking.Room.Status != "Available")
        {
            return Conflict(new
            {
                message =
                    "Phòng đang bảo trì hoặc chưa sẵn sàng."
            });
        }

        var today =
            DateOnly.FromDateTime(DateTime.Today);

        if (today < booking.CheckIn ||
            today >= booking.CheckOut)
        {
            return BadRequest(new
            {
                message =
                    "Chỉ có thể nhận phòng trong khoảng " +
                    "ngày lưu trú đã đăng ký."
            });
        }

        booking.Status = "CheckedIn";

        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            message = "Nhận phòng thành công.",
            bookingId = booking.Id,
            roomNumber = booking.Room.RoomNumber,
            status = booking.Status
        });
    }

    // ==========================================
    // 4. ADMIN / STAFF TRẢ PHÒNG
    //
    // PATCH /api/bookings/{id}/checkout
    // ==========================================

    [HttpPatch("{id:int}/checkout")]
    public async Task<IActionResult> CheckOut(int id)
    {
        var bookingInfo = await _db.Bookings
            .AsNoTracking()
            .Where(b => b.Id == id)
            .Select(b => new
            {
                b.RoomTypeId
            })
            .FirstOrDefaultAsync();

        if (bookingInfo == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockRoomTypeAsync(
            bookingInfo.RoomTypeId);

        var booking = await _db.Bookings
            .FirstOrDefaultAsync(b => b.Id == id);

        if (booking == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        if (booking.Status != "CheckedIn")
        {
            return BadRequest(new
            {
                message =
                    "Chỉ có thể trả phòng khi khách đã nhận phòng."
            });
        }

        booking.Status = "CheckedOut";
        booking.ActualCheckOutAt = DateTime.Now;

        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            message = "Trả phòng thành công.",
            bookingId = booking.Id,
            status = booking.Status,
            booking.ActualCheckOutAt
        });
    }

    // ==========================================
    // 5. ADMIN / STAFF HỦY ĐƠN
    //
    // PATCH /api/bookings/admin/{id}/cancel
    //
    // Không tự hủy đơn đã thanh toán.
    // ==========================================

    [HttpPatch("admin/{id:int}/cancel")]
    public async Task<IActionResult> CancelBooking(int id)
    {
        var bookingInfo = await _db.Bookings
            .AsNoTracking()
            .Where(b => b.Id == id)
            .Select(b => new
            {
                b.RoomTypeId
            })
            .FirstOrDefaultAsync();

        if (bookingInfo == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockRoomTypeAsync(
            bookingInfo.RoomTypeId);

        var booking = await _db.Bookings
            .FirstOrDefaultAsync(b => b.Id == id);

        if (booking == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        if (booking.Status != "Pending" &&
            booking.Status != "Confirmed")
        {
            return BadRequest(new
            {
                message =
                    "Chỉ có thể hủy đơn Pending hoặc Confirmed."
            });
        }

        // Đơn Paid phải qua quy trình hoàn tiền.

        bool isPaid = await _db.Payments
            .AnyAsync(p =>
                p.BookingId == id &&
                p.Status == "Paid");

        if (isPaid)
        {
            return Conflict(new
            {
                message =
                    "Đơn đã thanh toán. " +
                    "Vui lòng xử lý hoàn tiền trước khi hủy."
            });
        }

        // Không hủy khi còn giao dịch Pending.

        bool hasPendingPayment = await _db.Payments
            .AnyAsync(p =>
                p.BookingId == id &&
                p.Status == "Pending");

        if (hasPendingPayment)
        {
            return Conflict(new
            {
                message =
                    "Đơn còn giao dịch thanh toán đang chờ. " +
                    "Vui lòng kiểm tra hoặc xử lý giao dịch trước."
            });
        }

        booking.Status = "Cancelled";
        booking.RoomId = null;

        if (booking.CancellationReviewStatus ==
            "Pending")
        {
            booking.CancellationReviewStatus =
                "Approved";

            booking.CancellationReviewedAt =
                DateTime.Now;
        }

        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            message =
                "Đã hủy đơn đặt phòng.",
            bookingId = booking.Id,
            status = booking.Status
        });
    }

    // ==========================================
    // 6. CHẤP NHẬN YÊU CẦU HỦY
    //
    // PATCH
    // /api/bookings/admin/{id}/approve-cancellation
    // ==========================================

    [HttpPatch("admin/{id:int}/approve-cancellation")]
    public async Task<IActionResult> ApproveCancellation(
        int id)
    {
        var bookingInfo = await _db.Bookings
            .AsNoTracking()
            .Where(b => b.Id == id)
            .Select(b => new
            {
                b.RoomTypeId
            })
            .FirstOrDefaultAsync();

        if (bookingInfo == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockRoomTypeAsync(
            bookingInfo.RoomTypeId);

        // Không tự hủy đơn đã thanh toán.

        bool isPaid = await _db.Payments
            .AnyAsync(p =>
                p.BookingId == id &&
                p.Status == "Paid");

        if (isPaid)
        {
            return Conflict(new
            {
                message =
                    "Đơn đã thanh toán. " +
                    "Cần xử lý hoàn tiền trước khi chấp nhận hủy."
            });
        }

        bool hasPendingPayment = await _db.Payments
            .AnyAsync(p =>
                p.BookingId == id &&
                p.Status == "Pending");

        if (hasPendingPayment)
        {
            return Conflict(new
            {
                message =
                    "Đơn có giao dịch thanh toán đang chờ. " +
                    "Vui lòng xử lý giao dịch trước khi duyệt hủy."
            });
        }

        var now = DateTime.Now;

        // Chỉ thay đổi trạng thái nếu đơn vẫn
        // Confirmed và yêu cầu hủy vẫn Pending.

        int affected = await _db.Bookings
            .Where(b =>
                b.Id == id &&
                b.RoomTypeId ==
                    bookingInfo.RoomTypeId &&
                b.Status == "Confirmed" &&
                b.CancellationReviewStatus ==
                    "Pending")
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(
                    b => b.Status,
                    "Cancelled")
                .SetProperty(
                    b => b.RoomId,
                    (int?)null)
                .SetProperty(
                    b => b.CancellationReviewStatus,
                    "Approved")
                .SetProperty(
                    b => b.CancellationReviewedAt,
                    now));

        if (affected != 1)
        {
            return Conflict(new
            {
                message =
                    "Đơn không có yêu cầu hủy đang chờ " +
                    "hoặc trạng thái đã thay đổi."
            });
        }

        await transaction.CommitAsync();

        return Ok(new
        {
            message =
                "Đã chấp nhận yêu cầu hủy đặt phòng.",
            bookingId = id,
            status = "Cancelled",
            cancellationReviewStatus = "Approved"
        });
    }

    // ==========================================
    // 7. TỪ CHỐI YÊU CẦU HỦY
    //
    // PATCH
    // /api/bookings/admin/{id}/reject-cancellation
    // ==========================================

    [HttpPatch("admin/{id:int}/reject-cancellation")]
    public async Task<IActionResult> RejectCancellation(
        int id)
    {
        var bookingInfo = await _db.Bookings
            .AsNoTracking()
            .Where(b => b.Id == id)
            .Select(b => new
            {
                b.RoomTypeId
            })
            .FirstOrDefaultAsync();

        if (bookingInfo == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockRoomTypeAsync(
            bookingInfo.RoomTypeId);

        var now = DateTime.Now;

        int affected = await _db.Bookings
            .Where(b =>
                b.Id == id &&
                b.RoomTypeId ==
                    bookingInfo.RoomTypeId &&
                b.Status == "Confirmed" &&
                b.CancellationReviewStatus ==
                    "Pending")
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(
                    b => b.CancellationReviewStatus,
                    "Rejected")
                .SetProperty(
                    b => b.CancellationReviewedAt,
                    now));

        if (affected != 1)
        {
            return Conflict(new
            {
                message =
                    "Đơn không có yêu cầu hủy đang chờ " +
                    "hoặc trạng thái đã thay đổi."
            });
        }

        await transaction.CommitAsync();

        return Ok(new
        {
            message =
                "Đã từ chối yêu cầu hủy đặt phòng.",
            bookingId = id,
            status = "Confirmed",
            cancellationReviewStatus = "Rejected"
        });
    }
}
