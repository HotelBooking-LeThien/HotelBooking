
using System;
using System.Linq;
using System.Threading.Tasks;

using HotelBooking.API.Data;
using HotelBooking.API.DTOs;
using HotelBooking.API.Models;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/admin/staff")]
[Authorize(Roles = "Admin")]
public class AdminStaffController : ControllerBase
{
    private readonly HotelBookingDbContext _db;
    private readonly IPasswordHasher<User> _hasher;

    public AdminStaffController(
        HotelBookingDbContext db,
        IPasswordHasher<User> hasher)
    {
        _db = db;
        _hasher = hasher;
    }

    // ==========================================
    // 1. DANH SÁCH NHÂN VIÊN
    // GET /api/admin/staff
    // ==========================================

    [HttpGet]
    public async Task<IActionResult> GetStaff()
    {
        var staff = await _db.Users
            .AsNoTracking()
            .Where(u => u.Role == "Staff")
            .OrderByDescending(u => u.CreatedAt)
            .ThenByDescending(u => u.Id)
            .Select(u => new
            {
                u.Id,
                u.FullName,
                u.Email,
                u.Role,
                u.IsActive,
                u.CreatedAt
            })
            .ToListAsync();

        return Ok(staff);
    }

    // ==========================================
    // 2. ADMIN TẠO TÀI KHOẢN NHÂN VIÊN
    // POST /api/admin/staff
    // ==========================================

    [HttpPost]
    public async Task<IActionResult> CreateStaff(
        [FromBody] CreateStaffRequest request)
    {
        string fullName = request.FullName.Trim();

        string email = request.Email
            .Trim()
            .ToLowerInvariant();

        if (fullName.Length < 2 ||
            fullName.Length > 100)
        {
            return BadRequest(new
            {
                message = "Họ tên phải có từ 2 đến 100 ký tự."
            });
        }

        if (string.IsNullOrWhiteSpace(email))
        {
            return BadRequest(new
            {
                message = "Vui lòng nhập email."
            });
        }

        if (request.Password.Length < 8 ||
            request.Password.Length > 128)
        {
            return BadRequest(new
            {
                message = "Mật khẩu phải có từ 8 đến 128 ký tự."
            });
        }

        if (request.Password != request.ConfirmPassword)
        {
            return BadRequest(new
            {
                message = "Mật khẩu xác nhận không khớp."
            });
        }

        bool exists = await _db.Users
            .AnyAsync(u => u.Email == email);

        if (exists)
        {
            return Conflict(new
            {
                message = "Email này đã tồn tại trong hệ thống."
            });
        }

        var staff = new User
        {
            FullName = fullName,
            Email = email,

            // Backend cố định vai trò Staff
            Role = "Staff",

            // Tài khoản mới được kích hoạt
            IsActive = true,

            PasswordHash = "",
            CreatedAt = DateTime.Now
        };

        // Băm mật khẩu trước khi lưu
        staff.PasswordHash = _hasher.HashPassword(
            staff,
            request.Password
        );

        _db.Users.Add(staff);

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException ex)
            when (ex.InnerException is SqlException sqlEx &&
                  (sqlEx.Number == 2601 ||
                   sqlEx.Number == 2627))
        {
            return Conflict(new
            {
                message = "Email này đã tồn tại trong hệ thống."
            });
        }

        return StatusCode(201, new
        {
            message = "Tạo tài khoản nhân viên thành công.",

            staff = new
            {
                staff.Id,
                staff.FullName,
                staff.Email,
                staff.Role,
                staff.IsActive,
                staff.CreatedAt
            }
        });
    }

    // ==========================================
    // 3. ADMIN KHÓA / MỞ KHÓA NHÂN VIÊN
    // PATCH /api/admin/staff/{id}/status
    // ==========================================

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> ChangeStaffStatus(
        int id,
        [FromBody] ChangeStaffStatusRequest request)
    {
        // Chỉ tìm tài khoản có Role = Staff
        var staff = await _db.Users
            .FirstOrDefaultAsync(u =>
                u.Id == id &&
                u.Role == "Staff"
            );

        if (staff == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy nhân viên."
            });
        }

        if (!request.IsActive.HasValue)
        {
            return BadRequest(new
            {
                message = "Vui lòng cung cấp trạng thái tài khoản."
            });
        }

        // true  = mở khóa
        // false = khóa
        staff.IsActive = request.IsActive.Value;

        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = staff.IsActive
                ? "Đã mở khóa tài khoản nhân viên."
                : "Đã khóa tài khoản nhân viên.",

            staff = new
            {
                staff.Id,
                staff.FullName,
                staff.Email,
                staff.Role,
                staff.IsActive,
                staff.CreatedAt
            }
        });
    }
}
