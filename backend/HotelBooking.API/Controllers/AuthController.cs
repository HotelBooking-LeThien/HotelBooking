
using System;
using System.Collections.Generic;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Threading.Tasks;

using HotelBooking.API.Data;
using HotelBooking.API.DTOs;
using HotelBooking.API.Models;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly HotelBookingDbContext _db;
    private readonly IConfiguration _config;
    private readonly IPasswordHasher<User> _hasher;

    public AuthController(
        HotelBookingDbContext db,
        IConfiguration config,
        IPasswordHasher<User> hasher)
    {
        _db = db;
        _config = config;
        _hasher = hasher;
    }

    // ==========================================
    // 1. ĐĂNG KÝ TÀI KHOẢN CUSTOMER
    // POST /api/auth/register
    // ==========================================

    [AllowAnonymous]
    [HttpPost("register")]
    public async Task<IActionResult> Register(
        [FromBody] RegisterRequest request)
    {
        string fullName = request.FullName.Trim();
        string email = request.Email.Trim().ToLowerInvariant();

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

        // Kiểm tra email đã tồn tại chưa
        bool emailExists = await _db.Users
            .AnyAsync(u => u.Email == email);

        if (emailExists)
        {
            return Conflict(new
            {
                message = "Email này đã được đăng ký."
            });
        }

        // Người đăng ký công khai chỉ được là Customer
        // Không cho phép tự tạo Admin hoặc Staff.
        var user = new User
        {
            FullName = fullName,
            Email = email,
            Role = "Customer",
            CreatedAt = DateTime.Now,
            PasswordHash = ""
        };

        // Băm mật khẩu trước khi lưu SQL Server
        user.PasswordHash = _hasher.HashPassword(
            user,
            request.Password
        );

        _db.Users.Add(user);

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
                message = "Email này đã được đăng ký."
            });
        }

        return StatusCode(201, new
        {
            message = "Đăng ký tài khoản thành công.",
            user = new
            {
                user.Id,
                user.FullName,
                user.Email,
                user.Role
            }
        });
    }

    // ==========================================
    // 2. ĐĂNG NHẬP CHUNG
    // ADMIN - STAFF - CUSTOMER
    // POST /api/auth/login
    // ==========================================

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<IActionResult> Login(
        [FromBody] LoginRequest request)
    {
        string email = request.Email
            .Trim()
            .ToLowerInvariant();

        // Tìm tài khoản trong SQL Server
        var user = await _db.Users
            .FirstOrDefaultAsync(u => u.Email == email);

        // Thông báo chung, không tiết lộ email tồn tại
        if (user == null)
        {
            return Unauthorized(new
            {
                message = "Email hoặc mật khẩu không đúng."
            });
        }

        // Chỉ chấp nhận 3 vai trò hợp lệ
        if (user.Role != "Admin" &&
            user.Role != "Staff" &&
            user.Role != "Customer")
        {
            return Unauthorized(new
            {
                message = "Tài khoản không thể đăng nhập."
            });
        }

        // Kiểm tra mật khẩu đã băm
        var verify = _hasher.VerifyHashedPassword(
            user,
            user.PasswordHash,
            request.Password
        );

        if (verify == PasswordVerificationResult.Failed)
        {
            return Unauthorized(new
            {
                message = "Email hoặc mật khẩu không đúng."
            });
        }

        // Cập nhật hash nếu thuật toán cần nâng cấp
        if (verify ==
            PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = _hasher.HashPassword(
                user,
                request.Password
            );

            await _db.SaveChangesAsync();
        }

        // ======================================
        // TẠO JWT THEO VAI TRÒ
        // ======================================

        string key = _config["Jwt:Key"]
            ?? throw new InvalidOperationException(
                "Thiếu cấu hình Jwt:Key."
            );

        string issuer = _config["Jwt:Issuer"]
            ?? throw new InvalidOperationException(
                "Thiếu cấu hình Jwt:Issuer."
            );

        string audience = _config["Jwt:Audience"]
            ?? throw new InvalidOperationException(
                "Thiếu cấu hình Jwt:Audience."
            );

        // Claims lấy từ SQL Server,
        // tuyệt đối không lấy Role do Frontend gửi.
        var claims = new List<Claim>
        {
            new(
                JwtRegisteredClaimNames.Sub,
                user.Id.ToString()
            ),

            new(
                ClaimTypes.NameIdentifier,
                user.Id.ToString()
            ),

            new(
                ClaimTypes.Email,
                user.Email
            ),

            new(
                ClaimTypes.Name,
                user.FullName
            ),

            new(
                ClaimTypes.Role,
                user.Role
            ),

            new(
                JwtRegisteredClaimNames.Jti,
                Guid.NewGuid().ToString()
            )
        };

        var signingKey = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(key)
        );

        var signingCredentials = new SigningCredentials(
            signingKey,
            SecurityAlgorithms.HmacSha256
        );

        DateTime expiresAt =
            DateTime.UtcNow.AddHours(2);

        var jwt = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: expiresAt,
            signingCredentials: signingCredentials
        );

        string accessToken =
            new JwtSecurityTokenHandler()
                .WriteToken(jwt);

        return Ok(new
        {
            accessToken,
            expiresAt,
            user = new
            {
                user.Id,
                user.FullName,
                user.Email,
                user.Role
            }
        });
    }

    // ==========================================
    // 3. LẤY THÔNG TIN TÀI KHOẢN HIỆN TẠI
    // GET /api/auth/me
    // ==========================================

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        string? idValue = User.FindFirstValue(
            ClaimTypes.NameIdentifier
        );

        if (!int.TryParse(idValue, out int userId))
        {
            return Unauthorized(new
            {
                message = "Token không hợp lệ."
            });
        }

        // Đọc thông tin mới nhất từ SQL Server
        var user = await _db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new
            {
                u.Id,
                u.FullName,
                u.Email,
                u.Role
            })
            .FirstOrDefaultAsync();

        if (user == null)
        {
            return Unauthorized(new
            {
                message = "Tài khoản không tồn tại."
            });
        }

        return Ok(user);
    }
}
