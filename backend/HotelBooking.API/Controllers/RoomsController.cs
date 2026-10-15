
using HotelBooking.API.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HotelBooking.API.Controllers;

[ApiController]
[Route("api/rooms")]
public class RoomsController : ControllerBase
{
    private readonly HotelBookingDbContext _context;

    public RoomsController(HotelBookingDbContext context)
    {
        _context = context;
    }

    // GET: api/rooms
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var rooms = await _context.Rooms
            .AsNoTracking()
            .OrderBy(r => r.RoomNumber)
            .Select(r => new
            {
                r.Id,
                r.RoomNumber,
                r.RoomTypeId,
                RoomTypeName = r.RoomType.Name,
                Price = r.RoomType.Price,
                Capacity = r.RoomType.Capacity,
                r.Status
            })
            .ToListAsync();

        return Ok(rooms);
    }

    // GET: api/rooms/1
    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var room = await _context.Rooms
            .AsNoTracking()
            .Where(r => r.Id == id)
            .Select(r => new
            {
                r.Id,
                r.RoomNumber,
                r.RoomTypeId,
                RoomTypeName = r.RoomType.Name,
                Price = r.RoomType.Price,
                Capacity = r.RoomType.Capacity,
                Size = r.RoomType.Size,
                Image = r.RoomType.Image,
                Description = r.RoomType.Description,
                r.Status
            })
            .FirstOrDefaultAsync();

        if (room == null)
        {
            return NotFound(new
            {
                message = "Không tìm thấy phòng."
            });
        }

        return Ok(room);
    }
}
