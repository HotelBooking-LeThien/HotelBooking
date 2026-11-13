
using System;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

using HotelBooking.API.Data;
using HotelBooking.API.DTOs;
using HotelBooking.API.Models;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/vouchers")]
public class VoucherController : ControllerBase
{
    private readonly HotelBookingDbContext _db;
    private readonly ILogger<VoucherController> _logger;

    public VoucherController(
        HotelBookingDbContext db,
        ILogger<VoucherController> logger)
    {
        _db = db;
        _logger = logger;
    }

    // ==========================================
    // 1. ADMIN/STAFF XEM DANH SÁCH VOUCHER
    // GET /api/vouchers/admin
    // ==========================================

    [HttpGet("admin")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> GetAll()
    {
        var vouchers = await _db.Vouchers
            .AsNoTracking()
            .OrderByDescending(v => v.CreatedAt)
            .ThenByDescending(v => v.Id)
            .Select(v => new
            {
                v.Id,
                v.Code,
                v.Name,
                v.Description,
                v.DiscountType,
                v.DiscountValue,
                v.MaxDiscountAmount,
                v.MinOrderAmount,
                v.UsageLimit,
                v.UsedCount,
                v.ReservedCount,
                v.StartAt,
                v.EndAt,
                v.IsActive
            })
            .ToListAsync();

        return Ok(vouchers);
    }

    // ==========================================
    // 2. ADMIN TẠO VOUCHER
    // POST /api/vouchers/admin
    // ==========================================

    [HttpPost("admin")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Create(
        [FromBody] CreateVoucherRequest request)
    {
        string code = (request.Code ?? "")
            .Trim()
            .ToUpperInvariant();

        string name = (request.Name ?? "").Trim();

        string? description =
            string.IsNullOrWhiteSpace(request.Description)
                ? null
                : request.Description.Trim();

        string discountType =
            (request.DiscountType ?? "").Trim();

        // Chỉ cho phép chữ A-Z, số, _ và -
        if (!Regex.IsMatch(
            code,
            @"^[A-Z0-9_-]{3,50}$"))
        {
            return BadRequest(new
            {
                message =
                    "Mã voucher phải từ 3 đến 50 ký tự, " +
                    "chỉ gồm chữ cái, chữ số, _ hoặc -."
            });
        }

        if (name.Length < 2 || name.Length > 150)
        {
            return BadRequest(new
            {
                message =
                    "Tên voucher phải từ 2 đến 150 ký tự."
            });
        }

        if (description?.Length > 500)
        {
            return BadRequest(new
            {
                message =
                    "Mô tả không được vượt quá 500 ký tự."
            });
        }

        if (discountType != "Percentage" &&
            discountType != "Fixed")
        {
            return BadRequest(new
            {
                message =
                    "DiscountType phải là Percentage hoặc Fixed."
            });
        }

        if (request.DiscountValue <= 0)
        {
            return BadRequest(new
            {
                message = "Giá trị giảm phải lớn hơn 0."
            });
        }

        if (discountType == "Percentage" &&
            request.DiscountValue > 100)
        {
            return BadRequest(new
            {
                message =
                    "Voucher phần trăm không được giảm quá 100%."
            });
        }

        if (request.MinOrderAmount < 0 ||
            (request.MaxDiscountAmount.HasValue &&
             request.MaxDiscountAmount.Value <= 0))
        {
            return BadRequest(new
            {
                message = "Giới hạn tiền giảm không hợp lệ."
            });
        }

        if (request.UsageLimit.HasValue &&
            request.UsageLimit.Value < 1)
        {
            return BadRequest(new
            {
                message =
                    "Giới hạn lượt sử dụng phải lớn hơn 0."
            });
        }

        if (request.StartAt == default ||
            request.EndAt <= request.StartAt)
        {
            return BadRequest(new
            {
                message =
                    "Ngày kết thúc phải sau ngày bắt đầu."
            });
        }

        bool exists = await _db.Vouchers
            .AnyAsync(v => v.Code == code);

        if (exists)
        {
            return Conflict(new
            {
                message = "Mã voucher đã tồn tại."
            });
        }

        var voucher = new Voucher
        {
            Code = code,
            Name = name,
            Description = description,

            DiscountType = discountType,
            DiscountValue = request.DiscountValue,

            MaxDiscountAmount =
                request.MaxDiscountAmount,

            MinOrderAmount = request.MinOrderAmount,

            UsageLimit = request.UsageLimit,
            UsedCount = 0,
            ReservedCount = 0,

            StartAt = ConvertVietnamTimeToUtc(request.StartAt),
            EndAt = ConvertVietnamTimeToUtc(request.EndAt),

            IsActive = request.IsActive,
            CreatedAt = DateTime.UtcNow
        };

        _db.Vouchers.Add(voucher);

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException ex)
        {
            // Ghi lại lỗi thực tế để kiểm tra trên Render
            _logger.LogError(
                ex,
                "Database error while creating voucher: {VoucherCode}",
                code
            );

            return StatusCode(500, new
            {
                message = "Không thể lưu voucher do lỗi cơ sở dữ liệu."
            });
        }

        return StatusCode(201, new
        {
            message = "Tạo voucher thành công.",
            voucher.Id,
            voucher.Code,
            voucher.Name,
            voucher.DiscountType,
            voucher.DiscountValue,
            voucher.StartAt,
            voucher.EndAt
        });
    }

    // ==========================================
    // 3. KHÁCH KIỂM TRA VOUCHER
    // POST /api/vouchers/validate
    // ==========================================

    [HttpPost("validate")]
    [AllowAnonymous]
    public async Task<IActionResult> Validate(
        [FromBody] ValidateVoucherRequest request)
    {
        string code = (request.Code ?? "")
            .Trim()
            .ToUpperInvariant();

        if (!Regex.IsMatch(
            code,
            @"^[A-Z0-9_-]{3,50}$"))
        {
            return BadRequest(new
            {
                message = "Mã voucher không hợp lệ."
            });
        }

        if (request.RoomTypeId <= 0)
        {
            return BadRequest(new
            {
                message = "Loại phòng không hợp lệ."
            });
        }

        var today =
            DateOnly.FromDateTime(DateTime.Today);

        if (request.CheckIn < today ||
            request.CheckOut <= request.CheckIn)
        {
            return BadRequest(new
            {
                message = "Ngày lưu trú không hợp lệ."
            });
        }

        var roomType = await _db.RoomTypes
            .AsNoTracking()
            .FirstOrDefaultAsync(
                r => r.Id == request.RoomTypeId);

        if (roomType == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy loại phòng."
            });
        }

        if (request.Guests < 1 ||
            request.Guests > roomType.Capacity)
        {
            return BadRequest(new
            {
                message = "Số khách vượt quá sức chứa."
            });
        }

        int nights =
            request.CheckOut.DayNumber -
            request.CheckIn.DayNumber;

        decimal originalAmount =
            nights * roomType.Price;

        var voucher = await _db.Vouchers
            .AsNoTracking()
            .FirstOrDefaultAsync(v => v.Code == code);

        if (voucher == null)
        {
            return NotFound(new
            {
                message = "Mã voucher không tồn tại."
            });
        }

        var now = DateTime.Now;

        if (!voucher.IsActive)
        {
            return BadRequest(new
            {
                message = "Mã voucher đã bị vô hiệu hóa."
            });
        }

        if (now < voucher.StartAt)
        {
            return BadRequest(new
            {
                message = "Voucher chưa đến thời gian sử dụng."
            });
        }

        if (now > voucher.EndAt)
        {
            return BadRequest(new
            {
                message = "Voucher đã hết hạn."
            });
        }

        if (originalAmount < voucher.MinOrderAmount)
        {
            return BadRequest(new
            {
                message =
                    "Đơn đặt phòng chưa đạt giá trị tối thiểu " +
                    "để sử dụng voucher."
            });
        }

        if (voucher.UsageLimit.HasValue &&
            voucher.UsedCount + voucher.ReservedCount
                >= voucher.UsageLimit.Value)
        {
            return Conflict(new
            {
                message = "Voucher đã hết lượt sử dụng."
            });
        }

        decimal discountAmount;

        if (voucher.DiscountType == "Percentage")
        {
            discountAmount =
                originalAmount * voucher.DiscountValue / 100m;
        }
        else if (voucher.DiscountType == "Fixed")
        {
            discountAmount = voucher.DiscountValue;
        }
        else
        {
            return BadRequest(new
            {
                message = "Loại voucher không hợp lệ."
            });
        }

        // Làm tròn số tiền VND
        discountAmount = Math.Round(
            discountAmount,
            0,
            MidpointRounding.AwayFromZero
        );

        if (voucher.MaxDiscountAmount.HasValue)
        {
            discountAmount = Math.Min(
                discountAmount,
                voucher.MaxDiscountAmount.Value
            );
        }

        // Không cho giảm vượt quá tiền phòng
        discountAmount = Math.Min(
            discountAmount,
            originalAmount
        );

        decimal finalAmount =
            originalAmount - discountAmount;

        return Ok(new
        {
            message = "Áp dụng voucher hợp lệ.",

            voucher = new
            {
                voucher.Id,
                voucher.Code,
                voucher.Name,
                voucher.DiscountType,
                voucher.DiscountValue
            },

            roomTypeId = roomType.Id,
            roomTypeName = roomType.Name,

            request.CheckIn,
            request.CheckOut,
            request.Guests,
            nights,

            originalAmount,
            discountAmount,
            finalAmount
        });
    }

    private static DateTime ConvertVietnamTimeToUtc(DateTime value)
    {
        // Nếu dữ liệu đã là UTC thì giữ nguyên
        if (value.Kind == DateTimeKind.Utc)
            return value;

        // Nếu đã có múi giờ Local thì chuyển sang UTC
        if (value.Kind == DateTimeKind.Local)
            return value.ToUniversalTime();

        // Nếu không có múi giờ, hiểu đây là giờ Việt Nam (UTC+7)
        return DateTime.SpecifyKind(
            value.AddHours(-7),
            DateTimeKind.Utc
        );
    }

}
