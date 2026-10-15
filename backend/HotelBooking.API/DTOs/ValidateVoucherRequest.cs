
using System;

namespace HotelBooking.API.DTOs;

public class ValidateVoucherRequest
{
    public string Code { get; set; } = "";

    public int RoomTypeId { get; set; }

    public DateOnly CheckIn { get; set; }

    public DateOnly CheckOut { get; set; }

    public int Guests { get; set; } = 1;
}
