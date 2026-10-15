
using System;
using System.Linq;
using System.Threading.Tasks;

using HotelBooking.API.Data;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/dashboard")]
[Authorize(Roles = "Admin,Staff")]
public class DashboardController : ControllerBase
{
    private readonly HotelBookingDbContext _db;

    public DashboardController(HotelBookingDbContext db)
    {
        _db = db;
    }

    // GET /api/dashboard/summary
    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary()
    {
        // 1. Thống kê phòng
        int totalRoomTypes =
            await _db.RoomTypes.CountAsync();

        int totalRooms =
            await _db.Rooms.CountAsync();

        int availableRooms =
            await _db.Rooms.CountAsync(
                r => r.Status == "Available"
            );

        int maintenanceRooms =
            await _db.Rooms.CountAsync(
                r => r.Status == "Maintenance"
            );

        // 2. Thống kê khách hàng
        int totalUsers =
            await _db.Users.CountAsync(
                u => u.Role == "Customer"
            );

        // 3. Thống kê đơn đặt phòng
        int totalBookings =
            await _db.Bookings.CountAsync();

        int pendingBookings =
            await _db.Bookings.CountAsync(
                b => b.Status == "Pending"
            );

        int confirmedBookings =
            await _db.Bookings.CountAsync(
                b => b.Status == "Confirmed"
            );

        int checkedInBookings =
            await _db.Bookings.CountAsync(
                b => b.Status == "CheckedIn"
            );

        int checkedOutBookings =
            await _db.Bookings.CountAsync(
                b => b.Status == "CheckedOut"
            );

        int cancelledBookings =
            await _db.Bookings.CountAsync(
                b => b.Status == "Cancelled"
            );

        // 4. Tổng giá trị đơn không bị hủy
        // Đây chưa phải doanh thu thanh toán thực tế.
        decimal bookingValue =
            await _db.Bookings
                .Where(b =>
                    b.Status == "Confirmed" ||
                    b.Status == "CheckedIn" ||
                    b.Status == "CheckedOut"
                )
                .SumAsync(b => (decimal?)b.TotalAmount)
                ?? 0m;

        // 5. Lấy 5 đơn gần đây
        var recentBookings =
            await _db.Bookings
                .AsNoTracking()
                .OrderByDescending(b => b.CreatedAt)
                .ThenByDescending(b => b.Id)
                .Take(5)
                .Select(b => new
                {
                    b.Id,
                    
customerName = b.GuestFullName
    ?? (b.User != null
        ? b.User.FullName
        : "Khách vãng lai")
,
                    roomTypeName = b.RoomType.Name,

                    roomNumber = b.Room != null
                        ? b.Room.RoomNumber
                        : null,

                    b.CheckIn,
                    b.CheckOut,
                    b.TotalAmount,
                    b.Status,
                    b.CreatedAt
                })
                .ToListAsync();

        return Ok(new
        {
            totalRoomTypes,
            totalRooms,
            availableRooms,
            maintenanceRooms,
            totalUsers,
            totalBookings,
            pendingBookings,
            confirmedBookings,
            checkedInBookings,
            checkedOutBookings,
            cancelledBookings,
            bookingValue,
            recentBookings
        });
    }
}
