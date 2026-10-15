
using System;

using HotelBooking.API.Models;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Data;

public partial class HotelBookingDbContext : DbContext
{
    public HotelBookingDbContext(
        DbContextOptions<HotelBookingDbContext> options)
        : base(options)
    {
    }

    // ==========================================
    // 1. CÁC BẢNG SQL SERVER
    // ==========================================

    public virtual DbSet<Booking> Bookings { get; set; }

    public virtual DbSet<Room> Rooms { get; set; }

    public virtual DbSet<RoomType> RoomTypes { get; set; }

    public virtual DbSet<User> Users { get; set; }

    public virtual DbSet<Voucher> Vouchers { get; set; }

    public virtual DbSet<VoucherUsage> VoucherUsages { get; set; }

    public virtual DbSet<Payment> Payments { get; set; }

    // ==========================================
    // 2. CẤU HÌNH ENTITY FRAMEWORK CORE
    // ==========================================

    protected override void OnModelCreating(
        ModelBuilder modelBuilder)
    {
        // ======================================
        // BẢNG BOOKINGS
        // ======================================

        modelBuilder.Entity<Booking>(entity =>
        {
            entity.HasKey(e => e.Id)
                .HasName("PK__Bookings__3214EC07DC997722");

            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("(sysdatetime())");

            // Pending / Confirmed / CheckedIn /
            // CheckedOut / Cancelled
            entity.Property(e => e.Status)
                .HasMaxLength(20)
                .HasDefaultValue("Pending");

            entity.Property(e => e.TotalAmount)
                .HasColumnType("decimal(18, 2)");

            // ==================================
            // THÔNG TIN KHÁCH ĐẶT PHÒNG
            // ==================================

            entity.Property(e => e.UserId)
                .IsRequired(false);

            entity.Property(e => e.GuestFullName)
                .HasMaxLength(150)
                .IsUnicode(true)
                .IsRequired(false);

            entity.Property(e => e.GuestPhone)
                .HasMaxLength(20)
                .IsUnicode(false)
                .IsRequired(false);

            // ==================================
            // PHƯƠNG THỨC THANH TOÁN
            // ==================================

            // PayOS  : Thanh toán trực tuyến
            // AtHotel: Thanh toán tại khách sạn
            // NULL   : Đơn cũ chưa xác định

            entity.Property(e => e.PaymentMethod)
                .HasMaxLength(20)
                .IsUnicode(false)
                .IsRequired(false);

            // ==================================
            // YÊU CẦU HỦY PHÒNG
            // ==================================

            entity.Property(e => e.CancellationRequestedAt)
                .HasColumnType("datetime2")
                .IsRequired(false);

            entity.Property(e => e.CancellationReason)
                .HasMaxLength(500)
                .IsUnicode(true)
                .IsRequired(false);

            entity.Property(e => e.CancellationReviewStatus)
                .HasMaxLength(20)
                .IsUnicode(true)
                .IsRequired(false);

            entity.Property(e => e.CancellationReviewedAt)
                .HasColumnType("datetime2")
                .IsRequired(false);

            // ==================================
            // VOUCHER VÀ GIÁ TIỀN
            // ==================================

            entity.Property(e => e.OriginalAmount)
                .HasColumnType("decimal(18, 2)")
                .IsRequired(false);

            entity.Property(e => e.DiscountAmount)
                .HasColumnType("decimal(18, 2)")
                .IsRequired(false);

            entity.Property(e => e.VoucherId)
                .IsRequired(false);

            // ==================================
            // QUAN HỆ BOOKING
            // ==================================

            entity.HasOne(e => e.Room)
                .WithMany(r => r.Bookings)
                .HasForeignKey(e => e.RoomId)
                .HasConstraintName("FK_Bookings_Rooms");

            entity.HasOne(e => e.RoomType)
                .WithMany(r => r.Bookings)
                .HasForeignKey(e => e.RoomTypeId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Bookings_RoomTypes");

            entity.HasOne(e => e.User)
                .WithMany(u => u.Bookings)
                .HasForeignKey(e => e.UserId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Bookings_Users");

            entity.HasOne(e => e.Voucher)
                .WithMany(v => v.Bookings)
                .HasForeignKey(e => e.VoucherId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Bookings_Vouchers");
        });

        // ======================================
        // BẢNG ROOMS
        // ======================================

        modelBuilder.Entity<Room>(entity =>
        {
            entity.HasKey(e => e.Id)
                .HasName("PK__Rooms__3214EC07C709369C");

            entity.HasIndex(
                    e => e.RoomNumber,
                    "UQ__Rooms__AE10E07A8DC1155C"
                )
                .IsUnique();

            entity.Property(e => e.RoomNumber)
                .HasMaxLength(20);

            entity.Property(e => e.Status)
                .HasMaxLength(20)
                .HasDefaultValue("Available");

            entity.HasOne(e => e.RoomType)
                .WithMany(r => r.Rooms)
                .HasForeignKey(e => e.RoomTypeId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Rooms_RoomTypes");
        });

        // ======================================
        // BẢNG ROOM TYPES
        // ======================================

        modelBuilder.Entity<RoomType>(entity =>
        {
            entity.HasKey(e => e.Id)
                .HasName("PK__RoomType__3214EC07882EF8A7");

            entity.Property(e => e.Image)
                .HasMaxLength(1000);

            entity.Property(e => e.Name)
                .HasMaxLength(100);

            entity.Property(e => e.Price)
                .HasColumnType("decimal(18, 2)");
        });

        // ======================================
        // BẢNG USERS
        // ADMIN / STAFF / CUSTOMER
        // ======================================

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(e => e.Id)
                .HasName("PK__Users__3214EC0766097316");

            entity.HasIndex(
                    e => e.Email,
                    "UQ__Users__A9D10534C3AB726A"
                )
                .IsUnique();

            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("(sysdatetime())");

            entity.Property(e => e.Email)
                .HasMaxLength(255);

            entity.Property(e => e.FullName)
                .HasMaxLength(100);

            entity.Property(e => e.PasswordHash)
                .HasMaxLength(500);

            entity.Property(e => e.Role)
                .HasMaxLength(20)
                .HasDefaultValue("Customer");

            entity.Property(e => e.IsActive)
                .HasDefaultValue(true);
        });

        // ======================================
        // BẢNG VOUCHERS
        // ======================================

        modelBuilder.Entity<Voucher>(entity =>
        {
            entity.ToTable("Vouchers");

            entity.HasKey(e => e.Id);

            entity.HasIndex(e => e.Code)
                .IsUnique();

            entity.Property(e => e.Code)
                .HasMaxLength(50)
                .IsUnicode(true)
                .IsRequired();

            entity.Property(e => e.Name)
                .HasMaxLength(150)
                .IsUnicode(true)
                .IsRequired();

            entity.Property(e => e.Description)
                .HasMaxLength(500)
                .IsUnicode(true)
                .IsRequired(false);

            // Percentage / Fixed
            entity.Property(e => e.DiscountType)
                .HasMaxLength(20)
                .IsUnicode(false)
                .IsRequired();

            entity.Property(e => e.DiscountValue)
                .HasColumnType("decimal(18, 2)");

            entity.Property(e => e.MaxDiscountAmount)
                .HasColumnType("decimal(18, 2)")
                .IsRequired(false);

            entity.Property(e => e.MinOrderAmount)
                .HasColumnType("decimal(18, 2)")
                .HasDefaultValue(0m);

            entity.Property(e => e.UsageLimit)
                .IsRequired(false);

            entity.Property(e => e.UsedCount)
                .HasDefaultValue(0);

            entity.Property(e => e.ReservedCount)
                .HasDefaultValue(0);

            entity.Property(e => e.StartAt)
                .HasColumnType("datetime2");

            entity.Property(e => e.EndAt)
                .HasColumnType("datetime2");

            entity.Property(e => e.IsActive)
                .HasDefaultValue(true);

            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("SYSDATETIME()");
        });

        // ======================================
        // BẢNG VOUCHER USAGES
        // ======================================

        modelBuilder.Entity<VoucherUsage>(entity =>
        {
            entity.ToTable("VoucherUsages");

            entity.HasKey(e => e.Id);

            entity.HasIndex(e => e.BookingId)
                .IsUnique();

            entity.Property(e => e.DiscountAmount)
                .HasColumnType("decimal(18, 2)");

            // Reserved / Redeemed / Released
            entity.Property(e => e.Status)
                .HasMaxLength(20)
                .IsUnicode(false)
                .HasDefaultValue("Reserved");

            entity.Property(e => e.CreatedAt)
                .HasColumnType("datetime2")
                .HasDefaultValueSql("SYSDATETIME()");

            entity.Property(e => e.RedeemedAt)
                .HasColumnType("datetime2")
                .IsRequired(false);

            entity.Property(e => e.ReleasedAt)
                .HasColumnType("datetime2")
                .IsRequired(false);

            entity.HasOne(e => e.Voucher)
                .WithMany(v => v.VoucherUsages)
                .HasForeignKey(e => e.VoucherId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_VoucherUsages_Vouchers");

            entity.HasOne(e => e.Booking)
                .WithMany()
                .HasForeignKey(e => e.BookingId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_VoucherUsages_Bookings");

            entity.HasOne(e => e.User)
                .WithMany()
                .HasForeignKey(e => e.UserId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_VoucherUsages_Users");
        });

        // ======================================
        // BẢNG PAYMENTS
        //
        // HỖ TRỢ:
        // - PAYOS TRỰC TUYẾN
        // - THANH TOÁN TẠI KHÁCH SẠN
        // ======================================

        modelBuilder.Entity<Payment>(entity =>
        {
            entity.ToTable("Payments");

            entity.HasKey(e => e.Id);

            // ==================================
            // MÃ GIAO DỊCH PAYOS
            // ==================================

            // PayOSOrderCode:
            // - PayOS: phải có mã giao dịch
            // - AtHotel: được phép NULL
            //
            // Chỉ các mã không NULL mới
            // tham gia chỉ mục duy nhất.

            entity.HasIndex(e => e.PayOSOrderCode)
                .IsUnique()
                .HasFilter("[PayOSOrderCode] IS NOT NULL")
                .HasDatabaseName(
                    "UX_Payments_PayOSOrderCode"
                );

            entity.Property(e => e.PayOSOrderCode)
                .HasColumnType("bigint")
                .IsRequired(false);

            // ==================================
            // MỖI BOOKING CHỈ CÓ 1 PAYMENT PAID
            // ==================================

            entity.HasIndex(e => e.BookingId)
                .IsUnique()
                .HasFilter("[Status] = 'Paid'")
                .HasDatabaseName(
                    "UX_Payments_OnePaidPerBooking"
                );

            // ==================================
            // THÔNG TIN LINK PAYOS
            // ==================================

            entity.Property(e => e.PayOSPaymentLinkId)
                .HasMaxLength(100)
                .IsUnicode(true)
                .IsRequired(false);

            entity.Property(e => e.CheckoutUrl)
                .HasMaxLength(2000)
                .IsUnicode(true)
                .IsRequired(false);

            // ==================================
            // GIÁ TIỀN
            // ==================================

            entity.Property(e => e.Amount)
                .HasColumnType("bigint");

            entity.Property(e => e.Currency)
                .HasMaxLength(3)
                .IsUnicode(false)
                .HasDefaultValue("VND");

            // ==================================
            // NHÀ CUNG CẤP THANH TOÁN
            // ==================================

            // PayOS hoặc AtHotel

            entity.Property(e => e.Provider)
                .HasMaxLength(20)
                .IsUnicode(false)
                .HasDefaultValue("PayOS");

            // ==================================
            // TRẠNG THÁI THANH TOÁN
            // ==================================

            // Pending / Paid / Cancelled /
            // Expired / Failed / Refunded

            entity.Property(e => e.Status)
                .HasMaxLength(20)
                .IsUnicode(false)
                .HasDefaultValue("Pending");

            entity.Property(e => e.ProviderReference)
                .HasMaxLength(150)
                .IsUnicode(true)
                .IsRequired(false);

            // ==================================
            // THỜI GIAN
            // ==================================

            entity.Property(e => e.CreatedAt)
                .HasColumnType("datetime2")
                .HasDefaultValueSql("SYSDATETIME()");

            entity.Property(e => e.PaidAt)
                .HasColumnType("datetime2")
                .IsRequired(false);

            entity.Property(e => e.ExpiresAt)
                .HasColumnType("datetime2")
                .IsRequired(false);

            entity.Property(e => e.UpdatedAt)
                .HasColumnType("datetime2")
                .IsRequired(false);

            // ==================================
            // THU TIỀN TẠI KHÁCH SẠN
            // ==================================

            // ID Admin / Staff xác nhận thu tiền

            entity.Property(e => e.CollectedByUserId)
                .IsRequired(false);

            // Ghi chú tại quầy

            entity.Property(e => e.CollectionNote)
                .HasMaxLength(500)
                .IsUnicode(true)
                .IsRequired(false);

            // ==================================
            // QUAN HỆ PAYMENT -> BOOKING
            // ==================================

            entity.HasOne(e => e.Booking)
                .WithMany()
                .HasForeignKey(e => e.BookingId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Payments_Bookings");
        });

        // Cho phép mở rộng cấu hình EF Core
        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(
        ModelBuilder modelBuilder);
}
