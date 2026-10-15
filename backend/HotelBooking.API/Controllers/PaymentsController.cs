
using System;
using System.Data;
using System.Linq;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

using HotelBooking.API.Data;
using HotelBooking.API.DTOs;
using HotelBooking.API.Models;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

using PayOS;
using PayOS.Models;
using PayOS.Models.V2.PaymentRequests;
using PayOS.Models.Webhooks;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/payments")]
public class PaymentsController : ControllerBase
{
    private readonly HotelBookingDbContext _db;
    private readonly PayOSClient? _payOS;
    private readonly IConfiguration _configuration;
    private readonly ILogger<PaymentsController> _logger;

    public PaymentsController(
        HotelBookingDbContext db,
        IServiceProvider services,
        IConfiguration configuration,
        ILogger<PaymentsController> logger)
    {
        _db = db;
        _payOS = services.GetService<PayOSClient>();
        _configuration = configuration;
        _logger = logger;
    }

    // ==========================================
    // KHÓA THANH TOÁN THEO MÃ BOOKING
    //
    // SQL SERVER:
    // sys.sp_getapplock
    //
    // POSTGRESQL:
    // pg_advisory_xact_lock
    //
    // Gọi sau khi mở database transaction.
    // Tất cả thao tác thanh toán cho cùng
    // booking phải dùng chung khóa này.
    // ==========================================

    private async Task LockPaymentAsync(int bookingId)
    {
        if (bookingId <= 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(bookingId));
        }

        if (_db.Database.CurrentTransaction == null)
        {
            throw new InvalidOperationException(
                "Phải mở transaction trước khi khóa thanh toán.");
        }

        if (_db.Database.IsNpgsql())
        {
            // Giới hạn thời gian chờ khóa
            // trong transaction PostgreSQL.
            await _db.Database.ExecuteSqlRawAsync(
                "SET LOCAL lock_timeout = '10s';");

            // Khóa gồm hai số nguyên:
            // 20261015: namespace riêng cho payment
            // bookingId: mã đơn cần khóa
            //
            // Transaction-level advisory lock
            // tự giải phóng khi COMMIT/ROLLBACK.

            await _db.Database.ExecuteSqlInterpolatedAsync($@"
                SELECT pg_advisory_xact_lock(
                    20261015,
                    {bookingId}
                );
            ");

            return;
        }

        if (_db.Database.IsSqlServer())
        {
            string lockName =
                $"HotelBooking:Payment:{bookingId}";

            await _db.Database.ExecuteSqlInterpolatedAsync($@"
                DECLARE @lockResult INT;

                EXEC @lockResult = sys.sp_getapplock
                    @Resource = {lockName},
                    @LockMode = 'Exclusive',
                    @LockOwner = 'Transaction',
                    @LockTimeout = 10000;

                IF @lockResult < 0
                    THROW 51001,
                        'Khong the khoa giao dich thanh toan.',
                        1;
            ");

            return;
        }

        throw new NotSupportedException(
            "Database provider không được hỗ trợ.");
    }

    // ==========================================
    // 1. TẠO LINK THANH TOÁN PAYOS
    //
    // POST /api/payments/create
    // ==========================================

    [HttpPost("create")]
    [AllowAnonymous]
    [EnableRateLimiting("BookingPublic")]
    public async Task<IActionResult> CreatePayment(
        [FromBody] CreatePaymentRequest request)
    {
        if (_payOS == null)
        {
            return StatusCode(503, new
            {
                message = "payOS chưa được cấu hình."
            });
        }

        if (request == null)
        {
            return BadRequest(new
            {
                message = "Thiếu thông tin thanh toán."
            });
        }

        string phone = (request.GuestPhone ?? "").Trim();

        if (request.BookingId <= 0 ||
            !Regex.IsMatch(phone, @"^0[0-9]{9}$"))
        {
            return BadRequest(new
            {
                message = "Thông tin thanh toán không hợp lệ."
            });
        }

        string frontendUrl = (
            _configuration["Frontend:BaseUrl"]
            ?? "http://localhost:5173"
        ).TrimEnd('/');

        // ======================================
        // MỞ TRANSACTION VÀ KHÓA PAYMENT
        // ======================================

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockPaymentAsync(request.BookingId);

        var booking = await _db.Bookings
            .AsNoTracking()
            .Where(b =>
                b.Id == request.BookingId &&
                b.GuestPhone == phone)
            .Select(b => new
            {
                b.Id,
                b.Status,
                b.PaymentMethod,
                b.TotalAmount
            })
            .FirstOrDefaultAsync();

        if (booking == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn phù hợp với " +
                    "mã đặt phòng và số điện thoại."
            });
        }

        // Chỉ đơn chọn payOS mới được tạo link.

        if (booking.PaymentMethod != "PayOS")
        {
            return Conflict(new
            {
                message =
                    "Đơn này không chọn thanh toán payOS. " +
                    "Vui lòng sử dụng hình thức đã đăng ký."
            });
        }

        if (booking.Status != "Pending" &&
            booking.Status != "Confirmed")
        {
            return Conflict(new
            {
                message =
                    "Trạng thái đơn không cho phép " +
                    "tạo giao dịch thanh toán."
            });
        }

        bool alreadyPaid = await _db.Payments
            .AnyAsync(p =>
                p.BookingId == booking.Id &&
                p.Status == "Paid");

        if (alreadyPaid)
        {
            return Conflict(new
            {
                message = "Đơn đã được thanh toán."
            });
        }

        // Tìm link Pending còn hạn.

        var existing = await _db.Payments
            .AsNoTracking()
            .Where(p =>
                p.BookingId == booking.Id &&
                p.Provider == "PayOS" &&
                p.Status == "Pending" &&
                p.CheckoutUrl != null &&
                (
                    p.ExpiresAt == null ||
                    p.ExpiresAt > DateTime.Now
                ))
            .OrderByDescending(p => p.CreatedAt)
            .FirstOrDefaultAsync();

        if (existing != null)
        {
            await transaction.CommitAsync();

            return Ok(new
            {
                message = "Đã có link thanh toán.",
                bookingId = booking.Id,
                paymentId = existing.Id,
                orderCode = existing.PayOSOrderCode,
                amount = existing.Amount,
                checkoutUrl = existing.CheckoutUrl,
                status = existing.Status
            });
        }

        // Không phát sinh link mới nếu
        // còn giao dịch Pending cần đối soát.

        bool hasPending = await _db.Payments
            .AnyAsync(p =>
                p.BookingId == booking.Id &&
                p.Status == "Pending");

        if (hasPending)
        {
            return Conflict(new
            {
                message =
                    "Đơn có giao dịch đang xử lý. " +
                    "Cần đối soát trước khi tạo link mới."
            });
        }

        // Kiểm tra số tiền.

        if (booking.TotalAmount <= 0 ||
            booking.TotalAmount > long.MaxValue ||
            decimal.Truncate(booking.TotalAmount)
                != booking.TotalAmount)
        {
            return BadRequest(new
            {
                message =
                    "Số tiền không hợp lệ cho thanh toán."
            });
        }

        long amount = (long)booking.TotalAmount;

        long orderCode =
            DateTimeOffset.UtcNow.ToUnixTimeSeconds()
            * 100000L
            + RandomNumberGenerator.GetInt32(100000);

        var now = DateTime.Now;

        var payment = new Payment
        {
            BookingId = booking.Id,
            PayOSOrderCode = orderCode,
            Amount = amount,
            Currency = "VND",
            Provider = "PayOS",
            Status = "Pending",
            CreatedAt = now,
            ExpiresAt = now.AddMinutes(15),
            UpdatedAt = now
        };

        _db.Payments.Add(payment);

        await _db.SaveChangesAsync();

        await transaction.CommitAsync();

        // ======================================
        // GỌI PAYOS SAU KHI LƯU GIAO DỊCH
        // ======================================

        try
        {
            var paymentRequest =
                new CreatePaymentLinkRequest
                {
                    OrderCode = orderCode,
                    Amount = amount,
                    Description = $"HB{booking.Id}",

                    ReturnUrl =
                        $"{frontendUrl}/payment-result" +
                        $"?bookingId={booking.Id}",

                    CancelUrl =
                        $"{frontendUrl}/payment-cancel" +
                        $"?bookingId={booking.Id}"
                };

            var paymentLink =
                await _payOS.PaymentRequests
                    .CreateAsync(paymentRequest);

            await _db.Payments
                .Where(p =>
                    p.Id == payment.Id &&
                    p.Status == "Pending")
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(
                        p => p.CheckoutUrl,
                        paymentLink.CheckoutUrl)
                    .SetProperty(
                        p => p.UpdatedAt,
                        DateTime.Now));

            return Ok(new
            {
                message =
                    "Tạo link thanh toán thành công.",

                bookingId = booking.Id,
                paymentId = payment.Id,
                orderCode,
                amount,
                checkoutUrl = paymentLink.CheckoutUrl,
                status = "Pending"
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Không xác định được kết quả tạo " +
                "link payOS cho PaymentId={PaymentId}",
                payment.Id);

            return StatusCode(502, new
            {
                message =
                    "Chưa xác định kết quả tạo link payOS; " +
                    "cần đối soát trước khi thử lại."
            });
        }
    }

    // ==========================================
    // 2. NHẬN WEBHOOK PAYOS
    //
    // POST /api/payments/webhook
    //
    // Không yêu cầu JWT vì payOS gọi đến.
    // Chỉ xử lý sau khi xác minh chữ ký.
    // ==========================================

    [HttpPost("webhook")]
    [AllowAnonymous]
    public async Task<IActionResult> ReceiveWebhook(
        [FromBody] Webhook webhook)
    {
        if (_payOS == null)
        {
            return StatusCode(503, new
            {
                message = "payOS chưa được cấu hình."
            });
        }

        if (webhook == null)
        {
            return BadRequest(new
            {
                message = "Webhook không hợp lệ."
            });
        }

        WebhookData verified;

        try
        {
            verified =
                await _payOS.Webhooks.VerifyAsync(webhook);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(
                ex,
                "Nhận webhook payOS có chữ ký không hợp lệ.");

            return BadRequest(new
            {
                message = "Chữ ký webhook không hợp lệ."
            });
        }

        // Chỉ ghi Paid với giao dịch thành công.

        if (!webhook.Success || webhook.Code != "00")
        {
            return Ok(new
            {
                message =
                    "Webhook đã xác minh, " +
                    "không phải thanh toán thành công."
            });
        }

        if (verified.OrderCode <= 0 ||
            verified.Amount <= 0)
        {
            return BadRequest(new
            {
                message = "Dữ liệu thanh toán không hợp lệ."
            });
        }

        long orderCode = verified.OrderCode;
        long amount = verified.Amount;

        // Lấy BookingId trước khi khóa.

        var paymentInfo = await _db.Payments
            .AsNoTracking()
            .Where(p =>
                p.PayOSOrderCode == orderCode &&
                p.Provider == "PayOS")
            .Select(p => new
            {
                p.Id,
                p.BookingId
            })
            .FirstOrDefaultAsync();

        // payOS có thể gửi webhook thử nghiệm
        // trong lúc đăng ký địa chỉ webhook.

        if (paymentInfo == null)
        {
            _logger.LogWarning(
                "Webhook payOS chưa có Payment, " +
                "OrderCode={OrderCode}",
                orderCode);

            return Ok(new
            {
                message =
                    "Đã tiếp nhận webhook; " +
                    "chưa có giao dịch tương ứng."
            });
        }

        // ======================================
        // TRANSACTION + PAYMENT LOCK
        // ======================================

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockPaymentAsync(paymentInfo.BookingId);

        var payment = await _db.Payments
            .FirstOrDefaultAsync(p =>
                p.PayOSOrderCode == orderCode);

        if (payment == null ||
            payment.Provider != "PayOS" ||
            payment.Amount != amount ||
            payment.Currency != "VND")
        {
            _logger.LogWarning(
                "Webhook payOS không khớp Payment, " +
                "OrderCode={OrderCode}",
                orderCode);

            return Conflict(new
            {
                message = "Thông tin thanh toán không khớp."
            });
        }

        // Webhook lặp lại không tạo Paid mới.

        if (payment.Status == "Paid")
        {
            await transaction.CommitAsync();

            return Ok(new
            {
                message =
                    "Giao dịch đã ghi nhận trước đó."
            });
        }

        if (payment.Status != "Pending")
        {
            _logger.LogWarning(
                "Giao dịch payOS cần đối soát. " +
                "Status={Status}, PaymentId={PaymentId}",
                payment.Status,
                payment.Id);

            return Conflict(new
            {
                message =
                    "Giao dịch cần đối soát thủ công."
            });
        }

        var booking = await _db.Bookings
            .FirstOrDefaultAsync(b =>
                b.Id == payment.BookingId);

        if (booking == null ||
            booking.TotalAmount != (decimal)amount)
        {
            _logger.LogError(
                "Webhook không khớp đơn hoặc số tiền, " +
                "PaymentId={PaymentId}",
                payment.Id);

            return Conflict(new
            {
                message =
                    "Đơn đặt phòng hoặc số tiền không khớp."
            });
        }

        bool bookingCancelled =
            booking.Status == "Cancelled";

        var now = DateTime.Now;

        // Chỉ webhook đã được xác minh
        // mới có thể ghi trạng thái Paid.

        payment.Status = "Paid";
        payment.PaidAt = now;
        payment.UpdatedAt = now;
        payment.ProviderReference = verified.Reference;

        // Nếu booking đã hủy:
        // ghi nhận tiền đã nhận nhưng không
        // tự động đổi trạng thái đơn hay hoàn tiền.

        if (!bookingCancelled &&
            booking.VoucherId.HasValue)
        {
            var usage = await _db.VoucherUsages
                .FirstOrDefaultAsync(u =>
                    u.BookingId == booking.Id &&
                    u.VoucherId == booking.VoucherId.Value);

            if (usage != null &&
                usage.Status == "Reserved")
            {
                var voucher = await _db.Vouchers
                    .FirstOrDefaultAsync(v =>
                        v.Id == usage.VoucherId);

                if (voucher != null &&
                    voucher.ReservedCount > 0)
                {
                    usage.Status = "Redeemed";
                    usage.RedeemedAt = now;

                    voucher.ReservedCount -= 1;
                    voucher.UsedCount += 1;
                }
                else
                {
                    _logger.LogError(
                        "Voucher cần đối soát sau thanh toán. " +
                        "BookingId={BookingId}",
                        booking.Id);
                }
            }
            else if (usage == null ||
                     usage.Status != "Redeemed")
            {
                _logger.LogError(
                    "VoucherUsage cần đối soát. " +
                    "BookingId={BookingId}",
                    booking.Id);
            }
        }

        await _db.SaveChangesAsync();

        await transaction.CommitAsync();

        if (bookingCancelled)
        {
            _logger.LogWarning(
                "Đơn đã hủy nhưng payOS ghi nhận tiền. " +
                "BookingId={BookingId}",
                booking.Id);
        }

        return Ok(new
        {
            message = "Đã ghi nhận thanh toán."
        });
    }

    // ==========================================
    // 3. TRA CỨU TRẠNG THÁI THANH TOÁN
    //
    // POST /api/payments/status
    // ==========================================

    [HttpPost("status")]
    [AllowAnonymous]
    [EnableRateLimiting("BookingPublic")]
    public async Task<IActionResult> GetPaymentStatus(
        [FromBody] CreatePaymentRequest request)
    {
        if (request == null ||
            request.BookingId <= 0 ||
            string.IsNullOrWhiteSpace(
                request.GuestPhone))
        {
            return BadRequest(new
            {
                message = "Thông tin tra cứu không hợp lệ."
            });
        }

        string phone = request.GuestPhone.Trim();

        if (!Regex.IsMatch(phone, @"^0[0-9]{9}$"))
        {
            return BadRequest(new
            {
                message = "Số điện thoại không hợp lệ."
            });
        }

        var booking = await _db.Bookings
            .AsNoTracking()
            .Where(b =>
                b.Id == request.BookingId &&
                b.GuestPhone == phone)
            .Select(b => new
            {
                b.Id,
                b.Status,
                b.PaymentMethod,
                b.TotalAmount
            })
            .FirstOrDefaultAsync();

        if (booking == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng phù hợp."
            });
        }

        // Ưu tiên Payment Paid trước.

        var paidPayment = await _db.Payments
            .AsNoTracking()
            .Where(p =>
                p.BookingId == booking.Id &&
                p.Status == "Paid")
            .OrderByDescending(p => p.PaidAt)
            .FirstOrDefaultAsync();

        var payment = paidPayment ??
            await _db.Payments
                .AsNoTracking()
                .Where(p =>
                    p.BookingId == booking.Id)
                .OrderByDescending(p => p.CreatedAt)
                .FirstOrDefaultAsync();

        return Ok(new
        {
            bookingId = booking.Id,
            bookingStatus = booking.Status,
            paymentMethod = booking.PaymentMethod,
            amount = booking.TotalAmount,

            paymentStatus =
                payment?.Status ?? "Unpaid",

            paidAt = payment?.PaidAt
        });
    }

    // ==========================================
    // 4. ADMIN / STAFF XÁC NHẬN THU TIỀN
    //
    // POST /api/payments/admin/collect-at-hotel
    // ==========================================

    [HttpPost("admin/collect-at-hotel")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> CollectAtHotel(
        [FromBody] CollectAtHotelRequest request)
    {
        if (request == null ||
            request.BookingId <= 0)
        {
            return BadRequest(new
            {
                message = "Mã đặt phòng không hợp lệ."
            });
        }

        string? note =
            string.IsNullOrWhiteSpace(
                request.CollectionNote)
                ? null
                : request.CollectionNote.Trim();

        if (note != null && note.Length > 500)
        {
            return BadRequest(new
            {
                message =
                    "Ghi chú thu tiền không được " +
                    "vượt quá 500 ký tự."
            });
        }

        // ======================================
        // XÁC ĐỊNH NHÂN VIÊN TỪ JWT
        // ======================================

        string? userIdText =
            User.FindFirstValue(
                ClaimTypes.NameIdentifier);

        if (!int.TryParse(
            userIdText,
            out int collectedByUserId))
        {
            return Unauthorized(new
            {
                message =
                    "Không xác định được tài khoản " +
                    "nhân viên đang đăng nhập."
            });
        }

        // Không nhận ID nhân viên từ request.

        // ======================================
        // TRANSACTION + PAYMENT LOCK
        // ======================================

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockPaymentAsync(request.BookingId);

        // Đọc lại trạng thái booking sau khóa.

        var booking = await _db.Bookings
            .FirstOrDefaultAsync(b =>
                b.Id == request.BookingId);

        if (booking == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy đơn đặt phòng."
            });
        }

        // ======================================
        // KIỂM TRA HÌNH THỨC THANH TOÁN
        // ======================================

        if (booking.PaymentMethod != "AtHotel")
        {
            return Conflict(new
            {
                message =
                    "Đơn này không chọn thanh toán " +
                    "tại khách sạn. Không thể xác nhận " +
                    "thu tiền tại quầy."
            });
        }

        if (booking.Status != "Pending" &&
            booking.Status != "Confirmed" &&
            booking.Status != "CheckedIn")
        {
            return Conflict(new
            {
                message =
                    "Trạng thái đơn hiện tại " +
                    "không cho phép thu tiền."
            });
        }

        if (booking.CancellationReviewStatus ==
            "Pending")
        {
            return Conflict(new
            {
                message =
                    "Đơn đang chờ duyệt yêu cầu hủy. " +
                    "Vui lòng xử lý trước khi thu tiền."
            });
        }

        // ======================================
        // NGĂN THU TRÙNG
        // ======================================

        bool alreadyPaid = await _db.Payments
            .AnyAsync(p =>
                p.BookingId == booking.Id &&
                p.Status == "Paid");

        if (alreadyPaid)
        {
            return Conflict(new
            {
                message =
                    "Đơn đã được ghi nhận thanh toán. " +
                    "Không thể thu tiền lần hai."
            });
        }

        bool hasPendingPayment = await _db.Payments
            .AnyAsync(p =>
                p.BookingId == booking.Id &&
                p.Status == "Pending");

        if (hasPendingPayment)
        {
            return Conflict(new
            {
                message =
                    "Đơn còn giao dịch Pending. " +
                    "Vui lòng đối soát trước khi " +
                    "xác nhận thu tiền tại quầy."
            });
        }

        // ======================================
        // KIỂM TRA SỐ TIỀN TỪ DATABASE
        // ======================================

        if (booking.TotalAmount <= 0 ||
            booking.TotalAmount > long.MaxValue ||
            decimal.Truncate(booking.TotalAmount)
                != booking.TotalAmount)
        {
            return BadRequest(new
            {
                message =
                    "Số tiền của đơn không hợp lệ."
            });
        }

        long amount =
            (long)booking.TotalAmount;

        var now = DateTime.Now;

        // ======================================
        // KIỂM TRA VOUCHER
        // ======================================

        VoucherUsage? voucherUsage = null;
        Voucher? voucher = null;

        if (booking.VoucherId.HasValue)
        {
            voucherUsage = await _db.VoucherUsages
                .FirstOrDefaultAsync(u =>
                    u.BookingId == booking.Id &&
                    u.VoucherId ==
                        booking.VoucherId.Value);

            if (voucherUsage == null ||
                voucherUsage.Status != "Reserved")
            {
                return Conflict(new
                {
                    message =
                        "Thông tin sử dụng voucher " +
                        "chưa đồng bộ. Cần kiểm tra " +
                        "trước khi xác nhận thu tiền."
                });
            }

            voucher = await _db.Vouchers
                .FirstOrDefaultAsync(v =>
                    v.Id == voucherUsage.VoucherId);

            if (voucher == null ||
                voucher.ReservedCount <= 0)
            {
                return Conflict(new
                {
                    message =
                        "Số lượt voucher không đồng bộ. " +
                        "Vui lòng kiểm tra trước khi thu."
                });
            }
        }

        // ======================================
        // GHI NHẬN THANH TOÁN TẠI QUẦY
        // ======================================

        var payment = new Payment
        {
            BookingId = booking.Id,

            PayOSOrderCode = null,
            PayOSPaymentLinkId = null,
            CheckoutUrl = null,

            Amount = amount,
            Currency = "VND",
            Provider = "AtHotel",
            Status = "Paid",

            CreatedAt = now,
            PaidAt = now,
            UpdatedAt = now,
            ExpiresAt = null,

            ProviderReference = null,

            CollectedByUserId =
                collectedByUserId,

            CollectionNote = note
        };

        _db.Payments.Add(payment);

        // ======================================
        // CHUYỂN VOUCHER SANG REDEEMED
        // ======================================

        if (voucherUsage != null &&
            voucher != null)
        {
            voucherUsage.Status = "Redeemed";
            voucherUsage.RedeemedAt = now;

            voucher.ReservedCount -= 1;
            voucher.UsedCount += 1;
        }

        // ======================================
        // LƯU CÙNG TRANSACTION
        // ======================================

        await _db.SaveChangesAsync();

        await transaction.CommitAsync();

        _logger.LogInformation(
            "Thu tiền tại khách sạn. " +
            "BookingId={BookingId}, " +
            "PaymentId={PaymentId}, " +
            "CollectedByUserId={UserId}",
            booking.Id,
            payment.Id,
            collectedByUserId);

        return Ok(new
        {
            message =
                "Đã xác nhận thu tiền tại khách sạn.",

            bookingId = booking.Id,
            paymentId = payment.Id,

            paymentMethod = "AtHotel",
            paymentStatus = "Paid",

            amount = payment.Amount,
            currency = payment.Currency,

            paidAt = payment.PaidAt,
            collectedByUserId,

            bookingStatus = booking.Status
        });
    }
}

// ==========================================
// DTO XÁC NHẬN THU TIỀN TẠI KHÁCH SẠN
// ==========================================

public class CollectAtHotelRequest
{
    public int BookingId { get; set; }

    public string? CollectionNote { get; set; }
}
