
using System.ComponentModel.DataAnnotations;

namespace HotelBooking.API.DTOs;

public class LookupBookingRequest
{
    [Range(1, int.MaxValue,
        ErrorMessage = "Mã đặt phòng không hợp lệ.")]
    public int BookingId { get; set; }

    [Required(
        ErrorMessage = "Vui lòng nhập số điện thoại.")]
    [RegularExpression(
        @"^0[0-9]{9}$",
        ErrorMessage = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.")]
    public string GuestPhone { get; set; } = "";
}
