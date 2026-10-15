
using System.ComponentModel.DataAnnotations;

namespace HotelBooking.API.DTOs;

public class RoomTypeRequest
{
    [Required(ErrorMessage = "Tên loại phòng không được để trống.")]
    [StringLength(100, MinimumLength = 2)]
    public string Name { get; set; } = "";

    // Dùng định dạng bất biến, không phụ thuộc ngôn ngữ Windows
    [Range(
        typeof(decimal),
        "0.01",
        "999999999999.99",
        ParseLimitsInInvariantCulture = true,
        ErrorMessage = "Giá phòng phải lớn hơn 0."
    )]
    public decimal Price { get; set; }

    [Range(1, 100)]
    public int Capacity { get; set; }

    [Range(1, 10000)]
    public int Size { get; set; }

    [StringLength(1000)]
    public string? Image { get; set; }

    public string? Description { get; set; }
}
