using System;

namespace HotelBooking.API.Models;

public partial class Booking
{
    public int Id { get; set; }
    public int? UserId { get; set; }
    public string? GuestFullName { get; set; }
    public string? GuestPhone { get; set; }
    public int? RoomId { get; set; }
    public int RoomTypeId { get; set; }
    public DateOnly CheckIn { get; set; }
    public DateOnly CheckOut { get; set; }
    public int Guests { get; set; }
    public decimal TotalAmount { get; set; }
    public string Status { get; set; } = null!;
    public DateTime CreatedAt { get; set; }
    public DateTime? ActualCheckOutAt { get; set; }
    public DateTime? CancellationRequestedAt { get; set; }
    public string? CancellationReason { get; set; }
    public string? CancellationReviewStatus { get; set; }
    public DateTime? CancellationReviewedAt { get; set; }
    // PayOS / AtHotel; NULL đối với đơn cũ.
    public string? PaymentMethod { get; set; }
    public decimal? OriginalAmount { get; set; }
    public decimal? DiscountAmount { get; set; }
    public int? VoucherId { get; set; }
    public virtual Voucher? Voucher { get; set; }
    public virtual Room? Room { get; set; }
    public virtual RoomType RoomType { get; set; } = null!;
    public virtual User? User { get; set; }
}
