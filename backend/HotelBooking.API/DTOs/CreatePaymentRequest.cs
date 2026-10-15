
namespace HotelBooking.API.DTOs;

public class CreatePaymentRequest
{
    public int BookingId { get; set; }

    // Dùng xác minh quyền truy cập đơn
    public string GuestPhone { get; set; } = "";
}
