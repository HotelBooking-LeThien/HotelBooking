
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
// 1. MÔI TRƯỜNG
// ==========================================

bool isDevelopment =
    builder.Environment.IsDevelopment();

bool isTesting =
    builder.Environment.IsEnvironment("Testing");

// ==========================================
// 2. USER SECRETS CHO TESTING
// ==========================================

// Development tự tải User Secrets theo
// cấu hình ASP.NET Core.
//
// Testing được nạp thủ công khi chạy
// thử trên máy tính cá nhân.
//
// Production dùng environment variables.

if (isTesting)
{
    builder.Configuration.AddUserSecrets<
        HotelBookingDbContext
    >(optional: true);

    // Đảm bảo biến môi trường được ưu tiên.
    builder.Configuration.AddEnvironmentVariables();
}

// ==========================================
// 3. CONTROLLERS + OPENAPI
// ==========================================

builder.Services.AddControllers();

builder.Services.AddOpenApi();

// ==========================================
// 4. DATABASE: SQL SERVER / POSTGRESQL
// ==========================================

// Nếu không khai báo Database:Provider,
// giữ nguyên hành vi cũ: SQL Server.
//
// Trên Render sẽ cấu hình:
// Database__Provider = PostgreSQL

string databaseProvider = (
    builder.Configuration["Database:Provider"]
    ?? "SqlServer"
).Trim();

// Connection string lấy từ:
//
// ConnectionStrings:DefaultConnection
//
// Tương ứng environment variable:
// ConnectionStrings__DefaultConnection
//
// Tuyệt đối không ghi mật khẩu Neon
// trực tiếp vào mã nguồn.

string connectionString =
    builder.Configuration.GetConnectionString(
        "DefaultConnection"
    ) ?? throw new InvalidOperationException(
        "Thiếu ConnectionStrings:DefaultConnection."
    );

if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "Connection string không được để trống."
    );
}

if (databaseProvider.Equals(
    "PostgreSQL",
    StringComparison.OrdinalIgnoreCase))
{
    builder.Services.AddDbContext<
        HotelBookingDbContext
    >(options =>
    {
        options.UseNpgsql(connectionString);
    });
}
else if (databaseProvider.Equals(
    "SqlServer",
    StringComparison.OrdinalIgnoreCase))
{
    builder.Services.AddDbContext<
        HotelBookingDbContext
    >(options =>
    {
        options.UseSqlServer(connectionString);
    });
}
else
{
    throw new InvalidOperationException(
        "Database:Provider chỉ chấp nhận " +
        "SqlServer hoặc PostgreSQL."
    );
}

// ==========================================
// 5. PAYOS SDK 2.x
// ==========================================

string? payosClientId =
    builder.Configuration["PAYOS_CLIENT_ID"];

string? payosApiKey =
    builder.Configuration["PAYOS_API_KEY"];

string? payosChecksumKey =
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
// 6. PASSWORD HASHER
// ==========================================

builder.Services.AddScoped<
    IPasswordHasher<User>,
    PasswordHasher<User>
>();

// ==========================================
// 7. JWT CONFIGURATION
// ==========================================

string jwtKey =
    builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException(
        "Thiếu Jwt:Key."
    );

string jwtIssuer =
    builder.Configuration["Jwt:Issuer"]
    ?? throw new InvalidOperationException(
        "Thiếu Jwt:Issuer."
    );

string jwtAudience =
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
// 8. JWT AUTHENTICATION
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

        // Sau khi xác thực chữ ký JWT,
        // kiểm tra tài khoản thật trong DB.
        //
        // Không cho phép tài khoản bị khóa
        // hoặc bị thay đổi vai trò tiếp tục
        // dùng JWT cũ.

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
                    out int userId))
                {
                    context.Fail(
                        "JWT không có ID tài khoản hợp lệ."
                    );
                    return;
                }

                if (string.IsNullOrWhiteSpace(
                    tokenRole))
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
// 9. AUTHORIZATION
// ==========================================

builder.Services.AddAuthorization();

// ==========================================
// 10. CORS FRONTEND
// ==========================================

// Giữ localhost cho phát triển.
//
// Thêm Cloudflare Pages chính thức.
//
// Frontend:PublicUrl vẫn hỗ trợ
// frontend URL tùy chỉnh, ví dụ Tunnel.

var allowedOrigins = new List<string>
{
    "http://localhost:5173",
    "http://localhost:4173",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:4173",

    "https://hotelbooking-2ii.pages.dev"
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

// Giữ chính sách cũ:
// BookingPublic = 5 requests / IP / phút.
//
// Chỉ tin CF-Connecting-IP trong Testing
// và request thực sự đến từ loopback.
//
// Production không tự tin các header IP
// do client cung cấp.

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

                if (!forwardedIp.Contains(',') &&
                    IPAddress.TryParse(
                        forwardedIp,
                        out IPAddress? parsedIp))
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
// 12. BUILD APPLICATION
// ==========================================

var app = builder.Build();

// ==========================================
// 13. DEVELOPMENT ONLY
// ==========================================

// Chỉ Development:
// - MapOpenApi
// - Tùy chọn tạo Admin mặc định
//
// Production / Testing:
// - Không tự tạo Admin
// - Không công khai OpenAPI
//
// Không tự động EnsureCreated/Migrate
// khi Backend khởi động.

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

    string? adminEmail =
        app.Configuration[
            "AdminSeed:Email"
        ]?.Trim().ToLowerInvariant();

    string? adminName =
        app.Configuration[
            "AdminSeed:Name"
        ];

    string? adminPassword =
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
// 15. RUN
// ==========================================

app.Run();
