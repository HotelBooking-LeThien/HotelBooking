
using HotelBooking.API.Data;
using HotelBooking.API.DTOs;
using HotelBooking.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/roomtypes")]
public class RoomTypesController : ControllerBase
{
    private readonly HotelBookingDbContext _context;

    public RoomTypesController(HotelBookingDbContext context)
    {
        _context = context;
    }

    // GET: api/roomtypes
    // Khách hàng và Admin đều có thể xem
    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> GetAll()
    {
        var roomTypes = await _context.RoomTypes
            .AsNoTracking()
            .OrderBy(r => r.Id)
            .Select(r => new
            {
                r.Id,
                r.Name,
                r.Price,
                r.Capacity,
                r.Size,
                r.Image,
                r.Description
            })
            .ToListAsync();

        return Ok(roomTypes);
    }

    // GET: api/roomtypes/1
    [HttpGet("{id:int}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetById(int id)
    {
        var roomType = await _context.RoomTypes
            .AsNoTracking()
            .Where(r => r.Id == id)
            .Select(r => new
            {
                r.Id,
                r.Name,
                r.Price,
                r.Capacity,
                r.Size,
                r.Image,
                r.Description
            })
            .FirstOrDefaultAsync();

        if (roomType == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy loại phòng."
            });
        }

        return Ok(roomType);
    }

    // POST: api/roomtypes
    // Chỉ tài khoản Admin có JWT hợp lệ mới được thêm
    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Create(
        [FromBody] RoomTypeRequest request)
    {
        var name = request.Name.Trim();

        if (string.IsNullOrWhiteSpace(name))
        {
            return BadRequest(new
            {
                message = "Tên loại phòng không được để trống."
            });
        }

        bool exists = await _context.RoomTypes
            .AnyAsync(r => r.Name == name);

        if (exists)
        {
            return Conflict(new
            {
                message = "Tên loại phòng đã tồn tại."
            });
        }

        var roomType = new RoomType
        {
            Name = name,
            Price = request.Price,
            Capacity = request.Capacity,
            Size = request.Size,
            Image = request.Image?.Trim(),
            Description = request.Description?.Trim()
        };

        _context.RoomTypes.Add(roomType);

        await _context.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetById),
            new { id = roomType.Id },
            new
            {
                roomType.Id,
                roomType.Name,
                roomType.Price,
                roomType.Capacity,
                roomType.Size,
                roomType.Image,
                roomType.Description
            }
        );
    }

    // PUT: api/roomtypes/1
    // Chỉ Admin được chỉnh sửa
    [HttpPut("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Update(
        int id,
        [FromBody] RoomTypeRequest request)
    {
        var roomType = await _context.RoomTypes.FindAsync(id);

        if (roomType == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy loại phòng."
            });
        }

        var name = request.Name.Trim();

        if (string.IsNullOrWhiteSpace(name))
        {
            return BadRequest(new
            {
                message = "Tên loại phòng không được để trống."
            });
        }

        bool duplicate = await _context.RoomTypes
            .AnyAsync(r => r.Name == name && r.Id != id);

        if (duplicate)
        {
            return Conflict(new
            {
                message = "Tên loại phòng đã tồn tại."
            });
        }

        roomType.Name = name;
        roomType.Price = request.Price;
        roomType.Capacity = request.Capacity;
        roomType.Size = request.Size;
        roomType.Image = request.Image?.Trim();
        roomType.Description = request.Description?.Trim();

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Cập nhật loại phòng thành công.",
            roomType.Id,
            roomType.Name,
            roomType.Price,
            roomType.Capacity,
            roomType.Size,
            roomType.Image,
            roomType.Description
        });
    }

    // DELETE: api/roomtypes/1
    // Chỉ Admin được xóa
    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Delete(int id)
    {
        var roomType = await _context.RoomTypes.FindAsync(id);

        if (roomType == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy loại phòng."
            });
        }

        // Không xóa loại phòng đang có phòng vật lý
        bool hasPhysicalRooms = await _context.Rooms
            .AnyAsync(r => r.RoomTypeId == id);

        if (hasPhysicalRooms)
        {
            return Conflict(new
            {
                message = "Không thể xóa vì loại phòng này đang có phòng vật lý."
            });
        }

        _context.RoomTypes.Remove(roomType);

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            return Conflict(new
            {
                message = "Không thể xóa vì dữ liệu đang được sử dụng."
            });
        }

        return Ok(new
        {
            message = "Đã xóa loại phòng thành công."
        });
    }
}
