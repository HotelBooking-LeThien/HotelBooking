using System;
using System.Collections.Generic;

namespace HotelBooking.API.Models;

public partial class RoomType
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public decimal Price { get; set; }

    public int Capacity { get; set; }

    public int Size { get; set; }

    public string? Image { get; set; }

    public string? Description { get; set; }

    public virtual ICollection<Booking> Bookings { get; set; } = new List<Booking>();

    public virtual ICollection<Room> Rooms { get; set; } = new List<Room>();
}
