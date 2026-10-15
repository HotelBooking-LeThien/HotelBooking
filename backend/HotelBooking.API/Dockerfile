
# Giai đoạn 1: Build ứng dụng ASP.NET Core
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build

WORKDIR /src

COPY . .

RUN dotnet restore "HotelBooking.API.csproj"

RUN dotnet publish "HotelBooking.API.csproj" \
    -c Release \
    -o /app/publish \
    --no-restore

# Giai đoạn 2: Chạy ứng dụng
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final

WORKDIR /app

# Cấu hình múi giờ Việt Nam
ENV TZ=Asia/Ho_Chi_Minh

# ASP.NET Core lắng nghe trên cổng 10000
ENV ASPNETCORE_URLS=http://0.0.0.0:10000

EXPOSE 10000

COPY --from=build /app/publish .

ENTRYPOINT ["dotnet", "HotelBooking.API.dll"]
