
using System.ComponentModel.DataAnnotations;

namespace HotelBooking.API.DTOs;

public class ChangeStaffStatusRequest
{
    [Required(ErrorMessage = "Vui lòng chọn trạng thái tài khoản.")]
    public bool? IsActive { get; set; }
}
