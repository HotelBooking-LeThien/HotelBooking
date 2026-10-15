
using System;
using System.Linq;
using System.Threading.Tasks;

using HotelBooking.API.Data;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/admin/users")]
[Authorize(Roles = "Admin")]
public class AdminUsersController : ControllerBase
{
    private readonly HotelBookingDbContext _db;

    public AdminUsersController(
        HotelBookingDbContext db)
    {
        _db = db;
    }

    // ========================================
    // 1. DANH SÁCH KHÁCH HÀNG SQL SERVER
    // GET /api/admin/users
    // ========================================

    [HttpGet]
    public async Task<IActionResult> GetCustomers(
        [FromQuery] string? search)
    {
        var query = _db.Users
            .AsNoTracking()
            .Where(u => u.Role == "Customer");

        // Lọc tên hoặc email
        if (!string.IsNullOrWhiteSpace(search))
        {
            string keyword = search.Trim();

            query = query.Where(u =>
                u.FullName.Contains(keyword) ||
                u.Email.Contains(keyword));
        }

        var customers = await query
            .OrderByDescending(u => u.CreatedAt)
            .ThenByDescending(u => u.Id)
            .Select(u => new
            {
                u.Id,
                u.FullName,
                u.Email,
                u.Role,
                u.CreatedAt,

                totalBookings = u.Bookings.Count(),

                pendingBookings = u.Bookings.Count(
                    b => b.Status == "Pending"
                ),

                confirmedBookings = u.Bookings.Count(
                    b => b.Status == "Confirmed"
                ),

                completedBookings = u.Bookings.Count(
                    b => b.Status == "CheckedOut"
                ),

                cancelledBookings = u.Bookings.Count(
                    b => b.Status == "Cancelled"
                ),

                bookingValue = u.Bookings
                    .Where(b =>
                        b.Status == "Confirmed" ||
                        b.Status == "CheckedIn" ||
                        b.Status == "CheckedOut"
                    )
                    .Sum(b => (decimal?)b.TotalAmount)
                    ?? 0m
            })
            .ToListAsync();

        return Ok(customers);
    }
}
