
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;

using HotelBooking.API.Data;
using HotelBooking.API.Models;
using PayOS;

using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

// ==========================================
// 1. MÔI TRƯỜNG CHẠY
// ==========================================
//
// Development:
// - Lập trình trên localhost
// - Có OpenAPI
// - Có thể tạo Admin mặc định
//
// Testing:
// - Kiểm thử qua Cloudflare Tunnel
// - Không mở OpenAPI
// - Không tự tạo Admin
//
// Production:
// - Dành cho triển khai chính thức
// ==========================================

bool isDevelopment =
    builder.Environment.IsDevelopment();

bool isTesting =
    builder.Environment.IsEnvironment("Testing");

// ==========================================
// 2. CẤU HÌNH USER SECRETS CHO TESTING
// ==========================================
//
// Mặc định, User Secrets thường được tải
// tự động trong môi trường Development.
//
// Testing sẽ nạp tường minh User Secrets
// từ project Backend hiện tại.
//
// Chỉ sử dụng cách này khi chạy thử
// trên máy tính cá nhân.
//
// Nạp lại biến môi trường sau User Secrets
// để biến môi trường được ưu tiên hơn.
// ==========================================

if (isTesting)
{
    builder.Configuration.AddUserSecrets<
        HotelBookingDbContext
    >(optional: true);

    builder.Configuration.AddEnvironmentVariables();
}

// ==========================================
// 3. CONTROLLERS VÀ OPENAPI
// ==========================================

builder.Services.AddControllers();

builder.Services.AddOpenApi();

// ==========================================
// 4. KẾT NỐI SQL SERVER
// ==========================================

var connectionString = builder.Configuration
    .GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException(
        "Thiếu DefaultConnection."
    );

builder.Services.AddDbContext<HotelBookingDbContext>(
    options =>
        options.UseSqlServer(connectionString)
);

// ==========================================
// 5. PAYOS SDK 2.x
// ==========================================
//
// Không ghi API Key trực tiếp vào code.
//
// Development / Testing:
// Có thể đọc từ User Secrets.
//
// Production:
// Nên dùng biến môi trường hoặc hệ thống
// quản lý bí mật phù hợp.
// ==========================================

var payosClientId =
    builder.Configuration["PAYOS_CLIENT_ID"];

var payosApiKey =
    builder.Configuration["PAYOS_API_KEY"];

var payosChecksumKey =
    builder.Configuration["PAYOS_CHECKSUM_KEY"];

bool hasAnyPayosKey =
    !string.IsNullOrWhiteSpace(payosClientId) ||
    !string.IsNullOrWhiteSpace(payosApiKey) ||
    !string.IsNullOrWhiteSpace(payosChecksumKey);

bool hasAllPayosKeys =
    !string.IsNullOrWhiteSpace(payosClientId) &&
    !string.IsNullOrWhiteSpace(payosApiKey) &&
    !string.IsNullOrWhiteSpace(payosChecksumKey);

if (hasAnyPayosKey && !hasAllPayosKeys)
{
    throw new InvalidOperationException(
        "Cấu hình payOS chưa đầy đủ: " +
        "PAYOS_CLIENT_ID, PAYOS_API_KEY, " +
        "PAYOS_CHECKSUM_KEY."
    );
}

if (hasAllPayosKeys)
{
    builder.Services.AddSingleton(
        new PayOSClient(
            payosClientId!,
            payosApiKey!,
            payosChecksumKey!
        )
    );
}

// ==========================================
// 6. BĂM MẬT KHẨU NGƯỜI DÙNG
// ==========================================

builder.Services.AddScoped<
    IPasswordHasher<User>,
    PasswordHasher<User>
>();

// ==========================================
// 7. CẤU HÌNH JWT
// ==========================================

var jwtKey =
    builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException(
        "Thiếu Jwt:Key."
    );

var jwtIssuer =
    builder.Configuration["Jwt:Issuer"]
    ?? throw new InvalidOperationException(
        "Thiếu Jwt:Issuer."
    );

var jwtAudience =
    builder.Configuration["Jwt:Audience"]
    ?? throw new InvalidOperationException(
        "Thiếu Jwt:Audience."
    );

if (Encoding.UTF8.GetByteCount(jwtKey) < 32)
{
    throw new InvalidOperationException(
        "Jwt:Key phải có ít nhất 32 byte."
    );
}

// ==========================================
// 8. XÁC THỰC JWT
// ==========================================

builder.Services
    .AddAuthentication(
        JwtBearerDefaults.AuthenticationScheme
    )
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;

        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = jwtIssuer,

                ValidateAudience = true,
                ValidAudience = jwtAudience,

                ValidateIssuerSigningKey = true,

                IssuerSigningKey =
                    new SymmetricSecurityKey(
                        Encoding.UTF8.GetBytes(jwtKey)
                    ),

                ValidateLifetime = true,

                RequireExpirationTime = true,

                ClockSkew =
                    TimeSpan.FromSeconds(30),

                NameClaimType =
                    ClaimTypes.Name,

                RoleClaimType =
                    ClaimTypes.Role
            };

        // ==================================
        // KIỂM TRA TÀI KHOẢN KHI JWT HỢP LỆ
        // ==================================

        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                string? userIdValue =
                    context.Principal?.FindFirstValue(
                        ClaimTypes.NameIdentifier
                    );

                string? tokenRole =
                    context.Principal?.FindFirstValue(
                        ClaimTypes.Role
                    );

                if (!int.TryParse(
                    userIdValue,
                    out int userId
                ))
                {
                    context.Fail(
                        "JWT không có ID tài khoản hợp lệ."
                    );

                    return;
                }

                if (string.IsNullOrWhiteSpace(
                    tokenRole
                ))
                {
                    context.Fail(
                        "JWT không có vai trò hợp lệ."
                    );

                    return;
                }

                var db = context.HttpContext
                    .RequestServices
                    .GetRequiredService<
                        HotelBookingDbContext
                    >();

                var user = await db.Users
                    .AsNoTracking()
                    .Where(u => u.Id == userId)
                    .Select(u => new
                    {
                        u.Id,
                        u.Role,
                        u.IsActive
                    })
                    .FirstOrDefaultAsync(
                        context.HttpContext.RequestAborted
                    );

                if (user == null)
                {
                    context.Fail(
                        "Tài khoản không tồn tại."
                    );

                    return;
                }

                if (!user.IsActive)
                {
                    context.Fail(
                        "Tài khoản đã bị khóa."
                    );

                    return;
                }

                if (user.Role != tokenRole)
                {
                    context.Fail(
                        "Vai trò tài khoản đã thay đổi. " +
                        "Vui lòng đăng nhập lại."
                    );

                    return;
                }

                if (user.Role != "Admin" &&
                    user.Role != "Staff" &&
                    user.Role != "Customer")
                {
                    context.Fail(
                        "Vai trò tài khoản không hợp lệ."
                    );

                    return;
                }
            }
        };
    });

// ==========================================
// 9. PHÂN QUYỀN
// ==========================================

builder.Services.AddAuthorization();

// ==========================================
// 10. CORS CHO REACT
// ==========================================
//
// Frontend:PublicUrl có thể là:
// https://abc.trycloudflare.com
//
// Chỉ thêm một origin HTTPS cụ thể.
//
// Không sử dụng AllowAnyOrigin().
// ==========================================

var allowedOrigins = new List<string>
{
    "http://localhost:5173",
    "http://localhost:4173",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:4173"
};

string? frontendPublicUrl =
    builder.Configuration["Frontend:PublicUrl"];

if (!string.IsNullOrWhiteSpace(frontendPublicUrl))
{
    string publicUrl =
        frontendPublicUrl.Trim().TrimEnd('/');

    bool validUrl = Uri.TryCreate(
        publicUrl,
        UriKind.Absolute,
        out Uri? parsedUrl
    );

    if (!validUrl ||
        parsedUrl == null ||
        parsedUrl.Scheme != Uri.UriSchemeHttps ||
        !string.IsNullOrEmpty(parsedUrl.UserInfo) ||
        !string.IsNullOrEmpty(parsedUrl.Query) ||
        !string.IsNullOrEmpty(parsedUrl.Fragment) ||
        parsedUrl.AbsolutePath != "/")
    {
        throw new InvalidOperationException(
            "Frontend:PublicUrl phải là HTTPS origin " +
            "hợp lệ, không có đường dẫn hoặc query."
        );
    }

    allowedOrigins.Add(
        parsedUrl.GetLeftPart(
            UriPartial.Authority
        )
    );
}

var distinctAllowedOrigins = allowedOrigins
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy(
        "ReactFrontend",
        policy =>
        {
            policy
                .WithOrigins(
                    distinctAllowedOrigins
                )
                .AllowAnyHeader()
                .AllowAnyMethod();
        }
    );
});

// ==========================================
// 11. RATE LIMITING
// ==========================================
//
// Giữ nguyên:
// 5 yêu cầu / IP / phút
// Chính sách: BookingPublic
//
// Trong Testing, khi Backend chỉ lắng nghe
// trên 127.0.0.1 và request đến từ
// cloudflared chạy cục bộ, có thể lấy
// CF-Connecting-IP để phân biệt người dùng.
//
// Không tin header này nếu request không
// đến từ địa chỉ loopback.
// ==========================================

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode =
        StatusCodes.Status429TooManyRequests;

    options.AddPolicy(
        "BookingPublic",
        context =>
        {
            IPAddress? remoteAddress =
                context.Connection.RemoteIpAddress;

            string clientIp =
                remoteAddress?.ToString()
                ?? "unknown";

            if (isTesting &&
                remoteAddress != null &&
                IPAddress.IsLoopback(remoteAddress))
            {
                string forwardedIp =
                    context.Request.Headers[
                        "CF-Connecting-IP"
                    ].ToString().Trim();

                // Chỉ nhận một địa chỉ IP hợp lệ,
                // không nhận chuỗi nhiều địa chỉ.

                if (!forwardedIp.Contains(',') &&
                    IPAddress.TryParse(
                        forwardedIp,
                        out IPAddress? parsedIp
                    ))
                {
                    clientIp = parsedIp.ToString();
                }
            }

            return RateLimitPartition
                .GetFixedWindowLimiter(
                    partitionKey: clientIp,
                    factory: _ =>
                        new FixedWindowRateLimiterOptions
                        {
                            PermitLimit = 5,

                            Window =
                                TimeSpan.FromMinutes(1),

                            QueueLimit = 0,

                            AutoReplenishment = true
                        }
                );
        }
    );

    options.OnRejected = async (
        context,
        token
    ) =>
    {
        context.HttpContext.Response.StatusCode =
            StatusCodes.Status429TooManyRequests;

        context.HttpContext.Response.ContentType =
            "application/json; charset=utf-8";

        await context.HttpContext.Response
            .WriteAsJsonAsync(
                new
                {
                    message =
                        "Bạn đã tra cứu hoặc gửi yêu cầu " +
                        "quá nhiều lần. Vui lòng thử lại " +
                        "sau khoảng 1 phút."
                },
                cancellationToken: token
            );
    };
});

// ==========================================
// 12. KHỞI TẠO ỨNG DỤNG
// ==========================================

var app = builder.Build();

// ==========================================
// 13. CHỈ MÔI TRƯỜNG DEVELOPMENT
// ==========================================
//
// Testing và Production sẽ không:
// - Công khai OpenAPI qua MapOpenApi
// - Tự động seed tài khoản Admin
// ==========================================

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();

    using var scope =
        app.Services.CreateScope();

    var db = scope.ServiceProvider
        .GetRequiredService<
            HotelBookingDbContext
        >();

    var hasher = scope.ServiceProvider
        .GetRequiredService<
            IPasswordHasher<User>
        >();

    var adminEmail =
        app.Configuration[
            "AdminSeed:Email"
        ]?.Trim().ToLowerInvariant();

    var adminName =
        app.Configuration[
            "AdminSeed:Name"
        ];

    var adminPassword =
        app.Configuration[
            "AdminSeed:Password"
        ];

    if (!string.IsNullOrWhiteSpace(adminEmail) &&
        !string.IsNullOrWhiteSpace(adminName) &&
        !string.IsNullOrWhiteSpace(adminPassword))
    {
        var existing = await db.Users
            .FirstOrDefaultAsync(
                u => u.Email == adminEmail
            );

        if (existing == null)
        {
            var admin = new User
            {
                FullName = adminName,

                Email = adminEmail,

                Role = "Admin",

                IsActive = true,

                PasswordHash = "",

                CreatedAt = DateTime.Now
            };

            admin.PasswordHash =
                hasher.HashPassword(
                    admin,
                    adminPassword
                );

            db.Users.Add(admin);

            await db.SaveChangesAsync();

            app.Logger.LogInformation(
                "Đã tạo tài khoản Admin Development."
            );
        }
        else if (existing.Role != "Admin")
        {
            throw new InvalidOperationException(
                "Email seed đã thuộc tài khoản " +
                "không phải Admin."
            );
        }
    }
}

// ==========================================
// 14. MIDDLEWARE
// ==========================================

app.UseRouting();

app.UseCors("ReactFrontend");

app.UseRateLimiter();

app.UseAuthentication();

app.UseAuthorization();

app.MapControllers();

// ==========================================
// 15. KHỞI ĐỘNG
// ==========================================

app.Run();
