
using System.Data;
using HotelBooking.API.Data;
using HotelBooking.API.DTOs;
using HotelBooking.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Controllers;

[ApiController]
[Authorize(Roles = "Admin")]
[Route("api/roominventory")]
public class RoomInventoryController : ControllerBase
{
    private readonly HotelBookingDbContext _db;

    public RoomInventoryController(HotelBookingDbContext db)
    {
        _db = db;
    }

    // ============================================
    // HÀM TỰ ĐỘNG SINH SỐ PHÒNG
    // ============================================

    private async Task<List<string>> GenerateRoomNumbers(
        int roomTypeId,
        int quantity)
    {
        // Lấy mọi số phòng trong khách sạn để tránh trùng
        var allRoomNumbers = await _db.Rooms
            .Select(r => r.RoomNumber)
            .ToListAsync();

        var used = allRoomNumbers.ToHashSet(
            StringComparer.OrdinalIgnoreCase
        );

        // Lấy dãy số phòng của loại đang quản lý
        var typeRoomNumbers = await _db.Rooms
            .Where(r => r.RoomTypeId == roomTypeId)
            .Select(r => r.RoomNumber)
            .ToListAsync();

        var numericNumbers = typeRoomNumbers
            .Where(n => int.TryParse(n, out _))
            .Select(int.Parse)
            .ToList();

        int nextNumber;

        if (numericNumbers.Count > 0)
        {
            // Ví dụ: 101, 102, 103 -> bắt đầu 104
            nextNumber = numericNumbers.Max() + 1;
        }
        else
        {
            // Loại mới chưa có phòng:
            // ID 4 -> bắt đầu 401
            nextNumber = roomTypeId * 100 + 1;
        }

        var result = new List<string>();

        while (result.Count < quantity)
        {
            string candidate = nextNumber.ToString();

            if (!used.Contains(candidate))
            {
                result.Add(candidate);
                used.Add(candidate);
            }

            nextNumber++;
        }

        return result;
    }

    // ============================================
    // GET: THỐNG KÊ SỐ LƯỢNG PHÒNG
    // ============================================

    [HttpGet("summary")]
    public async Task<IActionResult> Summary()
    {
        var data = await _db.RoomTypes
            .AsNoTracking()
            .OrderBy(t => t.Id)
            .Select(t => new
            {
                t.Id,
                t.Name,
                t.Price,
                t.Capacity,
                t.Size,
                t.Image,
                t.Description,

                TotalRooms = _db.Rooms.Count(r =>
                    r.RoomTypeId == t.Id),

                UsableRooms = _db.Rooms.Count(r =>
                    r.RoomTypeId == t.Id &&
                    r.Status == "Available"),

                MaintenanceRooms = _db.Rooms.Count(r =>
                    r.RoomTypeId == t.Id &&
                    r.Status == "Maintenance")
            })
            .ToListAsync();

        return Ok(data);
    }

    // ============================================
    // GET: DANH SÁCH PHÒNG VẬT LÝ
    // ============================================

    [HttpGet("roomtypes/{roomTypeId:int}/rooms")]
    public async Task<IActionResult> GetRooms(int roomTypeId)
    {
        var exists = await _db.RoomTypes
            .AnyAsync(t => t.Id == roomTypeId);

        if (!exists)
        {
            return NotFound(new
            {
                message = "Không tìm thấy loại phòng."
            });
        }

        var rooms = await _db.Rooms
            .AsNoTracking()
            .Where(r => r.RoomTypeId == roomTypeId)
            .OrderBy(r => r.Id)
            .Select(r => new
            {
                r.Id,
                r.RoomNumber,
                r.RoomTypeId,
                r.Status
            })
            .ToListAsync();

        return Ok(rooms);
    }

    // ============================================
    // POST: TẠO LOẠI PHÒNG + SỐ LƯỢNG
    // ============================================

    [HttpPost("roomtypes")]
    public async Task<IActionResult> CreateWithQuantity(
        CreateRoomTypeWithQuantityRequest request)
    {
        string name = request.Name.Trim();

        if (name.Length < 2)
        {
            return BadRequest(new
            {
                message = "Tên loại phòng không hợp lệ."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable
            );

        bool exists = await _db.RoomTypes
            .AnyAsync(t => t.Name == name);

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

        _db.RoomTypes.Add(roomType);

        await _db.SaveChangesAsync();

        // Sinh số phòng dựa trên ID loại phòng
        var numbers = await GenerateRoomNumbers(
            roomType.Id,
            request.Quantity
        );

        foreach (string number in numbers)
        {
            _db.Rooms.Add(new Room
            {
                RoomTypeId = roomType.Id,
                RoomNumber = number,
                Status = "Available"
            });
        }

        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        return StatusCode(201, new
        {
            message = "Tạo loại phòng thành công.",
            roomType.Id,
            roomType.Name,
            Quantity = request.Quantity,
            RoomNumbers = numbers
        });
    }

    // ============================================
    // POST: BỔ SUNG PHÒNG VẬT LÝ
    // ============================================

    [HttpPost("roomtypes/{roomTypeId:int}/rooms")]
    public async Task<IActionResult> AddRooms(
        int roomTypeId,
        AddPhysicalRoomsRequest request)
    {
        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable
            );

        var roomType = await _db.RoomTypes
            .FirstOrDefaultAsync(t => t.Id == roomTypeId);

        if (roomType == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy loại phòng."
            });
        }

        var numbers = await GenerateRoomNumbers(
            roomTypeId,
            request.Quantity
        );

        foreach (string number in numbers)
        {
            _db.Rooms.Add(new Room
            {
                RoomTypeId = roomTypeId,
                RoomNumber = number,
                Status = "Available"
            });
        }

        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            message = "Đã bổ sung phòng thành công.",
            roomTypeId,
            added = request.Quantity,
            roomNumbers = numbers
        });
    }

    // ============================================
    // PATCH: ĐỔI TRẠNG THÁI PHÒNG
    // ============================================

    [HttpPatch("rooms/{roomId:int}/status")]
    public async Task<IActionResult> UpdateStatus(
        int roomId,
        UpdatePhysicalRoomStatusRequest request)
    {
        if (request.Status != "Available" &&
            request.Status != "Maintenance")
        {
            return BadRequest(new
            {
                message = "Trạng thái không hợp lệ."
            });
        }

        var room = await _db.Rooms.FindAsync(roomId);

        if (room == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy phòng."
            });
        }

        if (request.Status == "Maintenance")
        {
            var today = DateOnly.FromDateTime(
                DateTime.Today
            );

            bool hasBooking = await _db.Bookings
                .AnyAsync(b =>
                    b.RoomId == roomId &&
                    (b.Status == "Confirmed" ||
                     b.Status == "CheckedIn") &&
                    b.CheckOut > today
                );

            if (hasBooking)
            {
                return Conflict(new
                {
                    message =
                        "Phòng có lịch đặt đang hiệu lực. " +
                        "Không thể chuyển sang bảo trì."
                });
            }
        }

        room.Status = request.Status;

        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = "Đã cập nhật trạng thái phòng.",
            room.Id,
            room.RoomNumber,
            room.Status
        });
    }

    // ============================================
    // PUT: ĐỔI SỐ PHÒNG
    // ============================================

    [HttpPut("rooms/{roomId:int}/number")]
    public async Task<IActionResult> ChangeRoomNumber(
        int roomId,
        [FromBody] ChangeRoomNumberRequest request)
    {
        string newNumber = request.RoomNumber.Trim();

        if (string.IsNullOrWhiteSpace(newNumber))
        {
            return BadRequest(new
            {
                message = "Số phòng không được để trống."
            });
        }

        var room = await _db.Rooms.FindAsync(roomId);

        if (room == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy phòng."
            });
        }

        bool duplicate = await _db.Rooms
            .AnyAsync(r =>
                r.RoomNumber == newNumber &&
                r.Id != roomId
            );

        if (duplicate)
        {
            return Conflict(new
            {
                message = "Số phòng đã được sử dụng."
            });
        }

        room.RoomNumber = newNumber;

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            return Conflict(new
            {
                message =
                    "Không thể đổi số phòng. " +
                    "Vui lòng kiểm tra mã phòng."
            });
        }

        return Ok(new
        {
            message = "Đổi số phòng thành công.",
            room.Id,
            room.RoomNumber
        });
    }

    // ============================================
    // DELETE: XÓA PHÒNG VẬT LÝ
    // ============================================

    [HttpDelete("rooms/{roomId:int}")]
    public async Task<IActionResult> DeleteRoom(int roomId)
    {
        var room = await _db.Rooms.FindAsync(roomId);

        if (room == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy phòng."
            });
        }

        bool hasBooking = await _db.Bookings
            .AnyAsync(b => b.RoomId == roomId);

        if (hasBooking)
        {
            return Conflict(new
            {
                message =
                    "Phòng đã có lịch sử đặt phòng. " +
                    "Không thể xóa."
            });
        }

        _db.Rooms.Remove(room);

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            return Conflict(new
            {
                message = "Không thể xóa phòng này."
            });
        }

        return Ok(new
        {
            message = "Đã xóa phòng vật lý."
        });
    }
}
