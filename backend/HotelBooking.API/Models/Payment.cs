
using System;

namespace HotelBooking.API.Models;

public class Payment
{
    // ==========================================
    // 1. THÔNG TIN GIAO DỊCH
    // ==========================================

    public int Id { get; set; }

    // Mã đơn đặt phòng liên kết với giao dịch
    public int BookingId { get; set; }

    // ==========================================
    // 2. THÔNG TIN PAYOS
    // ==========================================

    // PayOS: có mã giao dịch
    // AtHotel: NULL vì không sử dụng payOS
    public long? PayOSOrderCode { get; set; }

    // ID liên kết thanh toán từ payOS
    public string? PayOSPaymentLinkId { get; set; }

    // URL thanh toán trực tuyến
    public string? CheckoutUrl { get; set; }

    // ==========================================
    // 3. SỐ TIỀN VÀ ĐƠN VỊ TIỀN TỆ
    // ==========================================

    // Số tiền thanh toán tính bằng VND
    public long Amount { get; set; }

    public string Currency { get; set; } = "VND";

    // ==========================================
    // 4. PHƯƠNG THỨC THANH TOÁN
    // ==========================================

    // PayOS: thanh toán trực tuyến
    // AtHotel: thanh toán tại khách sạn
    public string Provider { get; set; } = "PayOS";

    // ==========================================
    // 5. TRẠNG THÁI THANH TOÁN
    // ==========================================

    // Pending   : Đang chờ thanh toán
    // Paid      : Đã thanh toán
    // Cancelled : Đã hủy giao dịch
    // Expired   : Hết hạn thanh toán
    // Failed    : Thanh toán thất bại
    // Refunded  : Đã hoàn tiền
    public string Status { get; set; } = "Pending";

    // Mã tham chiếu từ nhà cung cấp thanh toán
    public string? ProviderReference { get; set; }

    // ==========================================
    // 6. THỜI GIAN GIAO DỊCH
    // ==========================================

    // Thời điểm tạo giao dịch
    public DateTime CreatedAt { get; set; }

    // Thời điểm thanh toán thành công
    public DateTime? PaidAt { get; set; }

    // Thời điểm hết hạn giao dịch
    public DateTime? ExpiresAt { get; set; }

    // Thời điểm cập nhật giao dịch
    public DateTime? UpdatedAt { get; set; }

    // ==========================================
    // 7. THU TIỀN TẠI KHÁCH SẠN
    // ==========================================

    // ID tài khoản Admin/Staff xác nhận thu tiền
    // NULL đối với giao dịch payOS
    public int? CollectedByUserId { get; set; }

    // Ghi chú khi thu tiền trực tiếp tại khách sạn
    public string? CollectionNote { get; set; }

    // ==========================================
    // 8. NAVIGATION PROPERTY
    // ==========================================

    public virtual Booking Booking { get; set; } = null!;
}
