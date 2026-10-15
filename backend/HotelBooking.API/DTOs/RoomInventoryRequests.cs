
using System.ComponentModel.DataAnnotations;

namespace HotelBooking.API.DTOs;

public class CreateRoomTypeWithQuantityRequest
{
    [Required]
    [StringLength(100, MinimumLength = 2)]
    public string Name { get; set; } = "";

    [Range(
        typeof(decimal),
        "0.01",
        "999999999999.99",
        ParseLimitsInInvariantCulture = true
    )]
    public decimal Price { get; set; }

    [Range(1, 100)]
    public int Capacity { get; set; }

    [Range(1, 10000)]
    public int Size { get; set; }

    [StringLength(1000)]
    public string? Image { get; set; }

    public string? Description { get; set; }

    [Range(1, 200)]
    public int Quantity { get; set; }
}

public class AddPhysicalRoomsRequest
{
    [Range(1, 200)]
    public int Quantity { get; set; }
}

public class UpdatePhysicalRoomStatusRequest
{
    [Required]
    public string Status { get; set; } = "";
}
