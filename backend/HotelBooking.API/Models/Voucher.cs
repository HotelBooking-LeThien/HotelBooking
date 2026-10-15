
using System;
using System.Collections.Generic;

namespace HotelBooking.API.Models;

public class Voucher
{
    public int Id { get; set; }

    public string Code { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    public string? Description { get; set; }

    // Percentage hoặc Fixed
    public string DiscountType { get; set; } = "Percentage";

    public decimal DiscountValue { get; set; }

    public decimal? MaxDiscountAmount { get; set; }

    public decimal MinOrderAmount { get; set; }

    public int? UsageLimit { get; set; }

    public int UsedCount { get; set; }

    public int ReservedCount { get; set; }

    public DateTime StartAt { get; set; }

    public DateTime EndAt { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; }

    // Quan hệ
    public virtual ICollection<Booking> Bookings { get; set; }
        = new List<Booking>();

    public virtual ICollection<VoucherUsage> VoucherUsages { get; set; }
        = new List<VoucherUsage>();
}
