using System;
using System.ComponentModel.DataAnnotations;

namespace HotelBooking.API.DTOs;

public class CreateBookingRequest
{
    [Range(1, int.MaxValue, ErrorMessage = "Loại phòng không hợp lệ.")]
    public int RoomTypeId { get; set; }

    [Required(ErrorMessage = "Vui lòng chọn ngày nhận phòng.")]
    public DateOnly CheckIn { get; set; }

    [Required(ErrorMessage = "Vui lòng chọn ngày trả phòng.")]
    public DateOnly CheckOut { get; set; }

    [Range(1, 100, ErrorMessage = "Số khách không hợp lệ.")]
    public int Guests { get; set; }

    [Required(ErrorMessage = "Vui lòng nhập họ tên người đặt.")]
    [StringLength(150, MinimumLength = 2, ErrorMessage = "Họ tên phải từ 2 đến 150 ký tự.")]
    public string GuestFullName { get; set; } = "";

    [Required(ErrorMessage = "Vui lòng nhập số điện thoại.")]
    [RegularExpression(@"^0[0-9]{9}$", ErrorMessage = "Số điện thoại phải có 10 chữ số và bắt đầu bằng 0.")]
    public string GuestPhone { get; set; } = "";

    [StringLength(50)]
    public string? VoucherCode { get; set; }

    [Required(ErrorMessage = "Vui lòng chọn hình thức thanh toán.")]
    [RegularExpression("^(PayOS|AtHotel)$", ErrorMessage = "Chỉ chấp nhận PayOS hoặc AtHotel.")]
    public string PaymentMethod { get; set; } = "";
}
