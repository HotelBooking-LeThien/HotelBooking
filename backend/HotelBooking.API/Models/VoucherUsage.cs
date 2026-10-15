
using System;

namespace HotelBooking.API.Models;

public class VoucherUsage
{
    public int Id { get; set; }

    public int VoucherId { get; set; }

    public int BookingId { get; set; }

    public int? UserId { get; set; }

    public decimal DiscountAmount { get; set; }

    // Reserved / Redeemed / Released
    public string Status { get; set; } = "Reserved";

    public DateTime CreatedAt { get; set; }

    public DateTime? RedeemedAt { get; set; }

    public DateTime? ReleasedAt { get; set; }

    public virtual Voucher Voucher { get; set; } = null!;

    public virtual Booking Booking { get; set; } = null!;

    public virtual User? User { get; set; }
}
