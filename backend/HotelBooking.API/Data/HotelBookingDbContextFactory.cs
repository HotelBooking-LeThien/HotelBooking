
using HotelBooking.API.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace HotelBooking.API.Data;

// Chỉ dùng để tạo migration PostgreSQL.
// Không thay đổi cấu hình database khi API chạy.

public class HotelBookingDbContextFactory
    : IDesignTimeDbContextFactory<HotelBookingDbContext>
{
    public HotelBookingDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<
            HotelBookingDbContext>();

        // Chuỗi kết nối giả chỉ để sinh migration.
        // Lệnh migrations add không kết nối database.
        // TUYỆT ĐỐI không dùng chuỗi này để update DB.

        options.UseNpgsql(
            "Host=localhost;" +
            "Database=hotelbooking_schema_only;" +
            "Username=unused;" +
            "Password=unused");

        return new HotelBookingDbContext(options.Options);
    }
}
