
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

    // ========================================
    // CÁC BẢNG DATABASE
    // ========================================

    public virtual DbSet<Booking> Bookings { get; set; }
    public virtual DbSet<Room> Rooms { get; set; }
    public virtual DbSet<RoomType> RoomTypes { get; set; }
    public virtual DbSet<User> Users { get; set; }
    public virtual DbSet<Voucher> Vouchers { get; set; }
    public virtual DbSet<VoucherUsage> VoucherUsages { get; set; }
    public virtual DbSet<Payment> Payments { get; set; }

    protected override void OnModelCreating(
        ModelBuilder modelBuilder)
    {
        // ====================================
        // NHẬN DIỆN DATABASE PROVIDER
        // ====================================

        bool isPostgreSql = Database.IsNpgsql();

        string dateTimeType = isPostgreSql
            ? "timestamp without time zone"
            : "datetime2";

        string currentTimeSql = isPostgreSql
            ? "LOCALTIMESTAMP"
            : "SYSDATETIME()";

        string moneyType = isPostgreSql
            ? "numeric(18,2)"
            : "decimal(18,2)";

        // ====================================
        // 1. BOOKINGS
        // ====================================

        modelBuilder.Entity<Booking>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.CreatedAt)
                .HasColumnType(dateTimeType)
                .HasDefaultValueSql(currentTimeSql);
            entity.Property(e => e.Status)
                .HasMaxLength(20)
                .HasDefaultValue("Pending");
            entity.Property(e => e.TotalAmount)
                .HasColumnType(moneyType);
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
            entity.Property(e => e.PaymentMethod)
                .HasMaxLength(20)
                .IsUnicode(false)
                .IsRequired(false);
            entity.Property(e => e.ActualCheckOutAt)
                .HasColumnType(dateTimeType)
                .IsRequired(false);
            // Thông tin yêu cầu hủy phòng
            entity.Property(e => e.CancellationRequestedAt)
                .HasColumnType(dateTimeType)
                .IsRequired(false);
            entity.Property(e => e.CancellationReason)
                .HasMaxLength(500)
                .IsUnicode(true)
                .IsRequired(false);
            entity.Property(e => e.CancellationReviewStatus)
                .HasMaxLength(20)
                .IsRequired(false);
            entity.Property(e => e.CancellationReviewedAt)
                .HasColumnType(dateTimeType)
                .IsRequired(false);
            // Voucher và tiền giảm
            entity.Property(e => e.OriginalAmount)
                .HasColumnType(moneyType)
                .IsRequired(false);
            entity.Property(e => e.DiscountAmount)
                .HasColumnType(moneyType)
                .IsRequired(false);
            entity.Property(e => e.VoucherId)
                .IsRequired(false);
            // Quan hệ Booking -> Room
            entity.HasOne(e => e.Room)
                .WithMany(r => r.Bookings)
                .HasForeignKey(e => e.RoomId)
                .HasConstraintName("FK_Bookings_Rooms");
            // Quan hệ Booking -> RoomType
            entity.HasOne(e => e.RoomType)
                .WithMany(r => r.Bookings)
                .HasForeignKey(e => e.RoomTypeId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Bookings_RoomTypes");
            // Quan hệ Booking -> User
            entity.HasOne(e => e.User)
                .WithMany(u => u.Bookings)
                .HasForeignKey(e => e.UserId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Bookings_Users");

            // Quan hệ Booking -> Voucher

            entity.HasOne(e => e.Voucher)
                .WithMany(v => v.Bookings)
                .HasForeignKey(e => e.VoucherId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Bookings_Vouchers");
        });

        // ====================================
        // 2. ROOMS
        // ====================================

        modelBuilder.Entity<Room>(entity =>
        {
            entity.HasKey(e => e.Id);

            entity.HasIndex(e => e.RoomNumber)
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

        // ====================================
        // 3. ROOM TYPES
        // ====================================

        modelBuilder.Entity<RoomType>(entity =>
        {
            entity.HasKey(e => e.Id);

            entity.Property(e => e.Image)
                .HasMaxLength(1000);

            entity.Property(e => e.Name)
                .HasMaxLength(100);

            entity.Property(e => e.Price)
                .HasColumnType(moneyType);
        });

        // ====================================
        // 4. USERS
        // ====================================

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(e => e.Id);

            entity.HasIndex(e => e.Email)
                .IsUnique();

            entity.Property(e => e.CreatedAt)
                .HasColumnType(dateTimeType)
                .HasDefaultValueSql(currentTimeSql);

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

        // ====================================
        // 5. VOUCHERS
        // ====================================

        modelBuilder.Entity<Voucher>(entity =>
        {
            entity.ToTable("Vouchers");

            entity.HasKey(e => e.Id);

            entity.HasIndex(e => e.Code)
                .IsUnique();

            entity.Property(e => e.Code)
                .HasMaxLength(50)
                .IsRequired();

            entity.Property(e => e.Name)
                .HasMaxLength(150)
                .IsRequired();

            entity.Property(e => e.Description)
                .HasMaxLength(500)
                .IsRequired(false);

            entity.Property(e => e.DiscountType)
                .HasMaxLength(20)
                .IsRequired();

            entity.Property(e => e.DiscountValue)
                .HasColumnType(moneyType);

            entity.Property(e => e.MaxDiscountAmount)
                .HasColumnType(moneyType)
                .IsRequired(false);

            entity.Property(e => e.MinOrderAmount)
                .HasColumnType(moneyType)
                .HasDefaultValue(0m);

            entity.Property(e => e.UsageLimit)
                .IsRequired(false);

            entity.Property(e => e.UsedCount)
                .HasDefaultValue(0);

            entity.Property(e => e.ReservedCount)
                .HasDefaultValue(0);

            entity.Property(e => e.StartAt)
                .HasColumnType(dateTimeType);

            entity.Property(e => e.EndAt)
                .HasColumnType(dateTimeType);

            entity.Property(e => e.IsActive)
                .HasDefaultValue(true);

            entity.Property(e => e.CreatedAt)
                .HasColumnType(dateTimeType)
                .HasDefaultValueSql(currentTimeSql);
        });

        // ====================================
        // 6. VOUCHER USAGES
        // ====================================

        modelBuilder.Entity<VoucherUsage>(entity =>
        {
            entity.ToTable("VoucherUsages");

            entity.HasKey(e => e.Id);

            entity.HasIndex(e => e.BookingId)
                .IsUnique();

            entity.Property(e => e.DiscountAmount)
                .HasColumnType(moneyType);

            entity.Property(e => e.Status)
                .HasMaxLength(20)
                .HasDefaultValue("Reserved");

            entity.Property(e => e.CreatedAt)
                .HasColumnType(dateTimeType)
                .HasDefaultValueSql(currentTimeSql);

            entity.Property(e => e.RedeemedAt)
                .HasColumnType(dateTimeType)
                .IsRequired(false);

            entity.Property(e => e.ReleasedAt)
                .HasColumnType(dateTimeType)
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

        // ====================================
        // 7. PAYMENTS
        // ====================================

        modelBuilder.Entity<Payment>(entity =>
        {
            entity.ToTable("Payments");

            entity.HasKey(e => e.Id);

            // PayOSOrderCode không NULL phải duy nhất.
            // AtHotel được phép NULL.

            entity.HasIndex(e => e.PayOSOrderCode)
                .IsUnique()
                .HasFilter(isPostgreSql
                    ? "\"PayOSOrderCode\" IS NOT NULL"
                    : "[PayOSOrderCode] IS NOT NULL")
                .HasDatabaseName(
                    "UX_Payments_PayOSOrderCode");

            entity.Property(e => e.PayOSOrderCode)
                .HasColumnType("bigint")
                .IsRequired(false);

            // Mỗi booking tối đa một payment Paid.

            entity.HasIndex(e => e.BookingId)
                .IsUnique()
                .HasFilter(isPostgreSql
                    ? "\"Status\" = 'Paid'"
                    : "[Status] = 'Paid'")
                .HasDatabaseName(
                    "UX_Payments_OnePaidPerBooking");

            entity.Property(e => e.PayOSPaymentLinkId)
                .HasMaxLength(100)
                .IsRequired(false);

            entity.Property(e => e.CheckoutUrl)
                .HasMaxLength(2000)
                .IsRequired(false);

            entity.Property(e => e.Amount)
                .HasColumnType("bigint");

            entity.Property(e => e.Currency)
                .HasMaxLength(3)
                .HasDefaultValue("VND");

            entity.Property(e => e.Provider)
                .HasMaxLength(20)
                .HasDefaultValue("PayOS");

            entity.Property(e => e.Status)
                .HasMaxLength(20)
                .HasDefaultValue("Pending");

            entity.Property(e => e.ProviderReference)
                .HasMaxLength(150)
                .IsRequired(false);

            entity.Property(e => e.CreatedAt)
                .HasColumnType(dateTimeType)
                .HasDefaultValueSql(currentTimeSql);

            entity.Property(e => e.PaidAt)
                .HasColumnType(dateTimeType)
                .IsRequired(false);

            entity.Property(e => e.ExpiresAt)
                .HasColumnType(dateTimeType)
                .IsRequired(false);

            entity.Property(e => e.UpdatedAt)
                .HasColumnType(dateTimeType)
                .IsRequired(false);

            // Thu tiền tại khách sạn

            entity.Property(e => e.CollectedByUserId)
                .IsRequired(false);

            entity.Property(e => e.CollectionNote)
                .HasMaxLength(500)
                .IsRequired(false);

            entity.HasOne(e => e.Booking)
                .WithMany()
                .HasForeignKey(e => e.BookingId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Payments_Bookings");
        });

        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(
        ModelBuilder modelBuilder);
}
