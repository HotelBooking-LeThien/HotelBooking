
using System.ComponentModel.DataAnnotations;

namespace HotelBooking.API.DTOs;

public class CancelBookingLookupRequest
{
    [Range(
        1,
        int.MaxValue,
        ErrorMessage = "Mã đặt phòng không hợp lệ."
    )]
    public int BookingId { get; set; }

    [Required(
        ErrorMessage = "Vui lòng nhập số điện thoại."
    )]
    [RegularExpression(
        @"^0[0-9]{9}$",
        ErrorMessage = "Số điện thoại không hợp lệ."
    )]
    public string GuestPhone { get; set; } = "";

    [StringLength(
        500,
        ErrorMessage = "Lý do hủy không được vượt quá 500 ký tự."
    )]
    public string? Reason { get; set; }
}
