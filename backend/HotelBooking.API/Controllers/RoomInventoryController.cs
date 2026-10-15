
using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Threading.Tasks;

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
    // HỖ TRỢ KHÓA SQL SERVER VÀ POSTGRESQL
    //
    // Các hàm khóa chỉ được gọi sau khi
    // đã mở transaction.
    // ============================================

    private async Task LockResourceAsync(string resource)
    {
        if (_db.Database.CurrentTransaction == null)
        {
            throw new InvalidOperationException(
                "Phải mở transaction trước khi khóa.");
        }

        if (_db.Database.IsNpgsql())
        {
            await _db.Database.ExecuteSqlRawAsync(
                "SET LOCAL lock_timeout = '10s';");

            // Cùng thuật toán khóa với
            // BookingsController và
            // AdminBookingsController.

            await _db.Database.ExecuteSqlInterpolatedAsync($@"
                SELECT pg_advisory_xact_lock(
                    hashtextextended({resource}, 0)
                );
            ");

            return;
        }

        if (_db.Database.IsSqlServer())
        {
            await _db.Database.ExecuteSqlInterpolatedAsync($@"
                DECLARE @lockResult INT;

                EXEC @lockResult = sys.sp_getapplock
                    @Resource = {resource},
                    @LockMode = 'Exclusive',
                    @LockOwner = 'Transaction',
                    @LockTimeout = 10000;

                IF @lockResult < 0
                    THROW 51002,
                        'Khong the khoa kho phong.',
                        1;
            ");

            return;
        }

        throw new NotSupportedException(
            "Database provider không được hỗ trợ.");
    }

    // ============================================
    // KHÓA THEO LOẠI PHÒNG
    //
    // Tên resource PHẢI giống các Controller
    // đặt phòng và quản lý đơn.
    // ============================================

    private Task LockRoomTypeAsync(int roomTypeId)
    {
        if (roomTypeId <= 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(roomTypeId));
        }

        return LockResourceAsync(
            $"HotelBooking:RoomType:{roomTypeId}");
    }

    // ============================================
    // KHÓA SINH SỐ PHÒNG
    //
    // Số phòng là duy nhất toàn khách sạn,
    // không chỉ trong một loại phòng.
    // ============================================

    private Task LockRoomNumbersAsync()
    {
        return LockResourceAsync(
            "HotelBooking:Inventory:RoomNumbers");
    }

    // ============================================
    // TỰ ĐỘNG SINH SỐ PHÒNG
    //
    // Chỉ gọi khi đã có khóa RoomNumbers
    // trong transaction.
    // ============================================

    private async Task<List<string>> GenerateRoomNumbers(
        int roomTypeId,
        int quantity)
    {
        var allRoomNumbers = await _db.Rooms
            .Select(r => r.RoomNumber)
            .ToListAsync();

        var used = allRoomNumbers.ToHashSet(
            StringComparer.OrdinalIgnoreCase);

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
            nextNumber = checked(
                numericNumbers.Max() + 1);
        }
        else
        {
            // Ví dụ: loại phòng 4 bắt đầu 401.
            nextNumber = checked(
                roomTypeId * 100 + 1);
        }

        var result = new List<string>();

        while (result.Count < quantity)
        {
            string candidate =
                nextNumber.ToString();

            if (!used.Contains(candidate))
            {
                result.Add(candidate);
                used.Add(candidate);
            }

            nextNumber = checked(nextNumber + 1);
        }

        return result;
    }

    // ============================================
    // 1. THỐNG KÊ SỐ LƯỢNG PHÒNG
    //
    // GET /api/roominventory/summary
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
    // 2. DANH SÁCH PHÒNG VẬT LÝ
    //
    // GET
    // /api/roominventory/roomtypes/{id}/rooms
    // ============================================

    [HttpGet("roomtypes/{roomTypeId:int}/rooms")]
    public async Task<IActionResult> GetRooms(
        int roomTypeId)
    {
        var exists = await _db.RoomTypes
            .AnyAsync(t => t.Id == roomTypeId);

        if (!exists)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy loại phòng."
            });
        }

        var rooms = await _db.Rooms
            .AsNoTracking()
            .Where(r =>
                r.RoomTypeId == roomTypeId)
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
    // 3. TẠO LOẠI PHÒNG + SỐ LƯỢNG
    //
    // POST /api/roominventory/roomtypes
    // ============================================

    [HttpPost("roomtypes")]
    public async Task<IActionResult> CreateWithQuantity(
        CreateRoomTypeWithQuantityRequest request)
    {
        if (request == null ||
            string.IsNullOrWhiteSpace(request.Name))
        {
            return BadRequest(new
            {
                message =
                    "Tên loại phòng không hợp lệ."
            });
        }

        string name = request.Name.Trim();

        if (name.Length < 2)
        {
            return BadRequest(new
            {
                message =
                    "Tên loại phòng không hợp lệ."
            });
        }

        // Đảm bảo số phòng không vượt giới hạn
        // tạo mới trong một yêu cầu.

        if (request.Quantity < 1 ||
            request.Quantity > 1000)
        {
            return BadRequest(new
            {
                message =
                    "Số lượng phòng phải từ 1 đến 1000."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        // Vì số phòng phải duy nhất trong
        // cả khách sạn, khóa này dùng chung
        // cho mọi yêu cầu sinh số phòng.

        await LockRoomNumbersAsync();

        bool exists = await _db.RoomTypes
            .AnyAsync(t => t.Name == name);

        if (exists)
        {
            return Conflict(new
            {
                message =
                    "Tên loại phòng đã tồn tại."
            });
        }

        var roomType = new RoomType
        {
            Name = name,
            Price = request.Price,
            Capacity = request.Capacity,
            Size = request.Size,
            Image = request.Image?.Trim(),
            Description =
                request.Description?.Trim()
        };

        _db.RoomTypes.Add(roomType);

        await _db.SaveChangesAsync();

        // Sinh số phòng sau khi đã có
        // ID loại phòng.

        var numbers = await GenerateRoomNumbers(
            roomType.Id,
            request.Quantity);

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
            message =
                "Tạo loại phòng thành công.",

            roomType.Id,
            roomType.Name,

            Quantity = request.Quantity,
            RoomNumbers = numbers
        });
    }

    // ============================================
    // 4. BỔ SUNG PHÒNG VẬT LÝ
    //
    // POST
    // /api/roominventory/roomtypes/{id}/rooms
    // ============================================

    [HttpPost("roomtypes/{roomTypeId:int}/rooms")]
    public async Task<IActionResult> AddRooms(
        int roomTypeId,
        AddPhysicalRoomsRequest request)
    {
        if (roomTypeId <= 0 ||
            request == null ||
            request.Quantity < 1 ||
            request.Quantity > 1000)
        {
            return BadRequest(new
            {
                message =
                    "Thông tin bổ sung phòng không hợp lệ."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        // Thứ tự khóa thống nhất:
        // 1. Khóa sinh số phòng toàn khách sạn
        // 2. Khóa theo loại phòng
        //
        // Nhờ đó tránh tạo số phòng trùng
        // và đồng bộ với thao tác đặt phòng.

        await LockRoomNumbersAsync();

        await LockRoomTypeAsync(roomTypeId);

        var roomType = await _db.RoomTypes
            .FirstOrDefaultAsync(t =>
                t.Id == roomTypeId);

        if (roomType == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy loại phòng."
            });
        }

        var numbers = await GenerateRoomNumbers(
            roomTypeId,
            request.Quantity);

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
            message =
                "Đã bổ sung phòng thành công.",

            roomTypeId,
            added = request.Quantity,
            roomNumbers = numbers
        });
    }

    // ============================================
    // 5. ĐỔI TRẠNG THÁI PHÒNG
    //
    // PATCH
    // /api/roominventory/rooms/{id}/status
    // ============================================

    [HttpPatch("rooms/{roomId:int}/status")]
    public async Task<IActionResult> UpdateStatus(
        int roomId,
        UpdatePhysicalRoomStatusRequest request)
    {
        if (request == null ||
            (request.Status != "Available" &&
             request.Status != "Maintenance"))
        {
            return BadRequest(new
            {
                message =
                    "Trạng thái không hợp lệ."
            });
        }

        // Lấy RoomTypeId để chọn đúng khóa.
        // Sau khi khóa sẽ đọc lại phòng.

        var roomInfo = await _db.Rooms
            .AsNoTracking()
            .Where(r => r.Id == roomId)
            .Select(r => new
            {
                r.RoomTypeId
            })
            .FirstOrDefaultAsync();

        if (roomInfo == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy phòng."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        await LockRoomTypeAsync(
            roomInfo.RoomTypeId);

        var room = await _db.Rooms
            .FirstOrDefaultAsync(r =>
                r.Id == roomId);

        if (room == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy phòng."
            });
        }

        if (request.Status == "Maintenance")
        {
            var today =
                DateOnly.FromDateTime(
                    DateTime.Today);

            // Không bảo trì phòng đang có
            // đơn Confirmed hoặc CheckedIn
            // còn hiệu lực.

            bool hasBooking = await _db.Bookings
                .AnyAsync(b =>
                    b.RoomId == roomId &&
                    (
                        b.Status == "Confirmed" ||
                        b.Status == "CheckedIn"
                    ) &&
                    b.CheckOut > today);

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
        await transaction.CommitAsync();

        return Ok(new
        {
            message =
                "Đã cập nhật trạng thái phòng.",

            room.Id,
            room.RoomNumber,
            room.Status
        });
    }

    // ============================================
    // 6. ĐỔI SỐ PHÒNG
    //
    // PUT
    // /api/roominventory/rooms/{id}/number
    // ============================================

    [HttpPut("rooms/{roomId:int}/number")]
    public async Task<IActionResult> ChangeRoomNumber(
        int roomId,
        [FromBody] ChangeRoomNumberRequest request)
    {
        if (request == null ||
            string.IsNullOrWhiteSpace(
                request.RoomNumber))
        {
            return BadRequest(new
            {
                message =
                    "Số phòng không được để trống."
            });
        }

        string newNumber =
            request.RoomNumber.Trim();

        if (newNumber.Length > 20)
        {
            return BadRequest(new
            {
                message =
                    "Số phòng không được vượt quá 20 ký tự."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        // Tránh va chạm với thao tác
        // tự động sinh số phòng.

        await LockRoomNumbersAsync();

        var room = await _db.Rooms
            .FirstOrDefaultAsync(r =>
                r.Id == roomId);

        if (room == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy phòng."
            });
        }

        bool duplicate = await _db.Rooms
            .AnyAsync(r =>
                r.RoomNumber == newNumber &&
                r.Id != roomId);

        if (duplicate)
        {
            return Conflict(new
            {
                message =
                    "Số phòng đã được sử dụng."
            });
        }

        room.RoomNumber = newNumber;

        try
        {
            await _db.SaveChangesAsync();
            await transaction.CommitAsync();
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
            message =
                "Đổi số phòng thành công.",

            room.Id,
            room.RoomNumber
        });
    }

    // ============================================
    // 7. XÓA PHÒNG VẬT LÝ
    //
    // DELETE
    // /api/roominventory/rooms/{id}
    // ============================================

    [HttpDelete("rooms/{roomId:int}")]
    public async Task<IActionResult> DeleteRoom(
        int roomId)
    {
        var roomInfo = await _db.Rooms
            .AsNoTracking()
            .Where(r => r.Id == roomId)
            .Select(r => new
            {
                r.RoomTypeId
            })
            .FirstOrDefaultAsync();

        if (roomInfo == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy phòng."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.ReadCommitted);

        // Đồng bộ với các thao tác
        // đặt phòng và phân phòng.

        await LockRoomTypeAsync(
            roomInfo.RoomTypeId);

        var room = await _db.Rooms
            .FirstOrDefaultAsync(r =>
                r.Id == roomId);

        if (room == null)
        {
            return NotFound(new
            {
                message =
                    "Không tìm thấy phòng."
            });
        }

        bool hasBooking = await _db.Bookings
            .AnyAsync(b =>
                b.RoomId == roomId);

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
            await transaction.CommitAsync();
        }
        catch (DbUpdateException)
        {
            return Conflict(new
            {
                message =
                    "Không thể xóa phòng này."
            });
        }

        return Ok(new
        {
            message =
                "Đã xóa phòng vật lý."
        });
    }
}
