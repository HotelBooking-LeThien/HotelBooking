
using System.ComponentModel.DataAnnotations;

namespace HotelBooking.API.DTOs;

public class ChangeRoomNumberRequest
{
    [Required(ErrorMessage = "Vui lòng nhập số phòng.")]
    [StringLength(20)]
    public string RoomNumber { get; set; } = "";
}
