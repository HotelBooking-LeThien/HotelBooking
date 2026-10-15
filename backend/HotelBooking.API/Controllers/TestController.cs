
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using HotelBooking.API.Data;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/test")]
public class TestController : ControllerBase
{
    private readonly HotelBookingDbContext _context;

    public TestController(HotelBookingDbContext context)
    {
        _context = context;
    }

    [HttpGet("database")]
    public async Task<IActionResult> CheckDatabase()
    {
        // Kiểm tra kết nối SQL Server
        bool connected = await _context.Database.CanConnectAsync();

        if (!connected)
        {
            return StatusCode(503, new
            {
                message = "Không thể kết nối SQL Server"
            });
        }

        // Đọc dữ liệu từ database
        int totalRoomTypes = await _context.RoomTypes.CountAsync();
        int totalRooms = await _context.Rooms.CountAsync();

        return Ok(new
        {
            message = "Kết nối SQL Server thành công!",
            database = "HotelBookingDB",
            totalRoomTypes,
            totalRooms
        });
    }
}
