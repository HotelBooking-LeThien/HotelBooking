
using System.ComponentModel.DataAnnotations;

namespace HotelBooking.API.DTOs;

public class AdminLoginRequest
{
    [Required]
    [EmailAddress]
    public string Email { get; set; } = "";

    [Required]
    public string Password { get; set; } = "";
}
