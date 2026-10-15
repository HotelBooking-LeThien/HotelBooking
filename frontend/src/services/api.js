
/*
==========================================
 HOTELBOOKING - API SERVICE
 React + Vite + ASP.NET Core + SQL Server
==========================================
*/

// ==========================================
// 1. CẤU HÌNH BACKEND
// ==========================================

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5050"
).replace(/\/+$/, "");

const AUTH_TOKEN_KEY = "hotel_auth_token";
const LEGACY_ADMIN_TOKEN_KEY = "hotel_admin_token";

// ==========================================
// 2. QUẢN LÝ JWT
// ==========================================

export function getAuthToken() {
  return sessionStorage.getItem(AUTH_TOKEN_KEY);
}

export function saveAuthToken(token) {
  if (!token || typeof token !== "string") {
    throw new Error("JWT Token không hợp lệ.");
  }

  sessionStorage.setItem(AUTH_TOKEN_KEY, token);
  sessionStorage.removeItem(LEGACY_ADMIN_TOKEN_KEY);
}

export function clearAuthToken() {
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
  sessionStorage.removeItem(LEGACY_ADMIN_TOKEN_KEY);
}

// Tương thích với các trang Admin cũ

export function getAdminToken() {
  return getAuthToken();
}

export function saveAdminToken(token) {
  saveAuthToken(token);
}

export function clearAdminToken() {
  clearAuthToken();
}

// ==========================================
// 3. HÀM GỌI API CHUNG
// ==========================================

async function apiRequest(path, options = {}) {
  const {
    token,
    signal,
    ...fetchOptions
  } = options;

  const headers = new Headers(
    fetchOptions.headers || {}
  );

  headers.set("Accept", "application/json");

  if (
    fetchOptions.body !== undefined &&
    fetchOptions.body !== null &&
    !headers.has("Content-Type")
  ) {
    headers.set(
      "Content-Type",
      "application/json"
    );
  }

  if (token) {
    headers.set(
      "Authorization",
      `Bearer ${token}`
    );
  }

  let response;

  try {
    response = await fetch(
      `${API_BASE_URL}${path}`,
      {
        ...fetchOptions,
        headers,
        signal
      }
    );
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }

    throw new Error(
      "Không thể kết nối Backend. " +
      "Hãy kiểm tra ASP.NET Core tại cổng 5050."
    );
  }

  // ========================================
  // ĐỌC PHẢN HỒI
  // ========================================

  let data = null;

  if (response.status !== 204) {
    const contentType =
      response.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    } else {
      data = await response.text();
    }
  }

  // ========================================
  // XỬ LÝ LỖI HTTP
  // ========================================

  if (!response.ok) {
    let message =
      `Yêu cầu thất bại. HTTP ${response.status}`;

    if (data && typeof data === "object") {
      message =
        data.message ||
        data.title ||
        message;

      // Lỗi validation từ ASP.NET Core
      if (data.errors) {
        const details = Object.values(data.errors)
          .flat()
          .map(String)
          .join("; ");

        if (details) {
          message += `: ${details}`;
        }
      }
    } else if (
      typeof data === "string" &&
      data.trim()
    ) {
      message = data.trim().slice(0, 500);
    }

    const error = new Error(message);

    // Cho React nhận biết loại lỗi
    error.status = response.status;
    error.data = data;

    throw error;
  }

  return data;
}

// ==========================================
// 4. LOẠI PHÒNG - PUBLIC
// ==========================================

// GET /api/roomtypes

export function getRoomTypes(options = {}) {
  return apiRequest(
    "/api/roomtypes",
    options
  );
}

// GET /api/roomtypes/{id}

export function getRoomTypeById(
  id,
  options = {}
) {
  return apiRequest(
    `/api/roomtypes/${encodeURIComponent(id)}`,
    options
  );
}

// ==========================================
// 5. PHÒNG VẬT LÝ - PUBLIC
// ==========================================

// GET /api/rooms

export function getPhysicalRooms(options = {}) {
  return apiRequest(
    "/api/rooms",
    options
  );
}

// GET /api/rooms/{id}

export function getPhysicalRoomById(
  id,
  options = {}
) {
  return apiRequest(
    `/api/rooms/${encodeURIComponent(id)}`,
    options
  );
}

// ==========================================
// 6. ĐĂNG KÝ / ĐĂNG NHẬP
// ==========================================

// POST /api/auth/register

export function registerAccount(data) {
  return apiRequest(
    "/api/auth/register",
    {
      method: "POST",
      body: JSON.stringify({
        fullName: data.fullName,
        email: data.email,
        password: data.password,
        confirmPassword: data.confirmPassword
      })
    }
  );
}

// POST /api/auth/login

export function loginAccount(
  email,
  password
) {
  return apiRequest(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify({
        email,
        password
      })
    }
  );
}

// GET /api/auth/me

export function getCurrentUser(token) {
  return apiRequest(
    "/api/auth/me",
    { token }
  );
}

// ==========================================
// 7. ADMIN AUTH CŨ
// ==========================================

// POST /api/adminauth/login

export function adminLogin(
  email,
  password
) {
  return apiRequest(
    "/api/adminauth/login",
    {
      method: "POST",
      body: JSON.stringify({
        email,
        password
      })
    }
  );
}

// GET /api/adminauth/me

export function getAdminProfile(token) {
  return apiRequest(
    "/api/adminauth/me",
    { token }
  );
}

// ==========================================
// 8. ADMIN - CRUD LOẠI PHÒNG
// ==========================================

// POST /api/roomtypes

export function createRoomType(
  data,
  token
) {
  return apiRequest(
    "/api/roomtypes",
    {
      method: "POST",
      token,
      body: JSON.stringify(data)
    }
  );
}

// PUT /api/roomtypes/{id}

export function updateRoomType(
  id,
  data,
  token
) {
  return apiRequest(
    `/api/roomtypes/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      token,
      body: JSON.stringify(data)
    }
  );
}

// DELETE /api/roomtypes/{id}

export function deleteRoomType(
  id,
  token
) {
  return apiRequest(
    `/api/roomtypes/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      token
    }
  );
}

// ==========================================
// 9. ADMIN - QUẢN LÝ SỐ LƯỢNG PHÒNG
// ==========================================

// GET /api/roominventory/summary

export function getRoomInventorySummary(token) {
  return apiRequest(
    "/api/roominventory/summary",
    { token }
  );
}

// GET /api/roominventory/roomtypes/{id}/rooms

export function getInventoryRooms(
  roomTypeId,
  token
) {
  return apiRequest(
    `/api/roominventory/roomtypes/${encodeURIComponent(roomTypeId)}/rooms`,
    { token }
  );
}

// POST /api/roominventory/roomtypes

export function createRoomTypeWithQuantity(
  data,
  token
) {
  return apiRequest(
    "/api/roominventory/roomtypes",
    {
      method: "POST",
      token,
      body: JSON.stringify(data)
    }
  );
}

// POST /api/roominventory/roomtypes/{id}/rooms

export function addPhysicalRooms(
  roomTypeId,
  quantity,
  token
) {
  return apiRequest(
    `/api/roominventory/roomtypes/${encodeURIComponent(roomTypeId)}/rooms`,
    {
      method: "POST",
      token,
      body: JSON.stringify({
        quantity
      })
    }
  );
}

// PATCH /api/roominventory/rooms/{id}/status

export function setPhysicalRoomStatus(
  roomId,
  status,
  token
) {
  return apiRequest(
    `/api/roominventory/rooms/${encodeURIComponent(roomId)}/status`,
    {
      method: "PATCH",
      token,
      body: JSON.stringify({
        status
      })
    }
  );
}

// DELETE /api/roominventory/rooms/{id}

export function deletePhysicalInventoryRoom(
  roomId,
  token
) {
  return apiRequest(
    `/api/roominventory/rooms/${encodeURIComponent(roomId)}`,
    {
      method: "DELETE",
      token
    }
  );
}

// ==========================================
// 10. ADMIN - ĐỔI SỐ PHÒNG
// ==========================================

// PUT /api/roominventory/rooms/{id}/number

export function changePhysicalRoomNumber(
  roomId,
  roomNumber,
  token
) {
  return apiRequest(
    `/api/roominventory/rooms/${encodeURIComponent(roomId)}/number`,
    {
      method: "PUT",
      token,
      body: JSON.stringify({
        roomNumber
      })
    }
  );
}

// ==========================================
// 11. ADMIN - QUẢN LÝ ĐẶT PHÒNG
// ==========================================

// GET /api/bookings/admin

export function getAdminBookings(
  token,
  status = ""
) {
  const query = status
    ? `?status=${encodeURIComponent(status)}`
    : "";

  return apiRequest(
    `/api/bookings/admin${query}`,
    { token }
  );
}

// PATCH /api/bookings/{id}/confirm

export function confirmAdminBooking(
  id,
  token
) {
  return apiRequest(
    `/api/bookings/${encodeURIComponent(id)}/confirm`,
    {
      method: "PATCH",
      token
    }
  );
}

// PATCH /api/bookings/{id}/checkin

export function checkInAdminBooking(
  id,
  token
) {
  return apiRequest(
    `/api/bookings/${encodeURIComponent(id)}/checkin`,
    {
      method: "PATCH",
      token
    }
  );
}

// PATCH /api/bookings/{id}/checkout

export function checkOutAdminBooking(
  id,
  token
) {
  return apiRequest(
    `/api/bookings/${encodeURIComponent(id)}/checkout`,
    {
      method: "PATCH",
      token
    }
  );
}

// PATCH /api/bookings/admin/{id}/cancel

export function cancelAdminBooking(
  id,
  token
) {
  return apiRequest(
    `/api/bookings/admin/${encodeURIComponent(id)}/cancel`,
    {
      method: "PATCH",
      token
    }
  );
}

// ==========================================
// 12. CUSTOMER - KIỂM TRA PHÒNG TRỐNG
// ==========================================

// GET /api/bookings/availability

export function checkRoomAvailability(data) {
  const params = new URLSearchParams({
    roomTypeId: String(data.roomTypeId),
    checkIn: data.checkIn,
    checkOut: data.checkOut,
    guests: String(data.guests)
  });

  return apiRequest(
    `/api/bookings/availability?${params.toString()}`
  );
}

// ==========================================
// 13. CUSTOMER - TẠO ĐƠN ĐẶT PHÒNG
// ==========================================

/*
POST /api/bookings

Hỗ trợ:
- Khách vãng lai
- Customer đăng nhập
- Voucher
- Thanh toán payOS
- Thanh toán tại khách sạn
*/

export function createSqlBooking(
  data,
  token = undefined
) {
  // Giữ đúng lựa chọn của người dùng.
  // Không tự đổi PayOS thành AtHotel
  // hoặc ngược lại.
  const paymentMethod = String(
    data.paymentMethod || ""
  ).trim();

  if (
    paymentMethod !== "PayOS" &&
    paymentMethod !== "AtHotel"
  ) {
    throw new Error(
      "Vui lòng chọn hình thức thanh toán hợp lệ."
    );
  }

  const requestBody = {
    roomTypeId: Number(data.roomTypeId),
    checkIn: data.checkIn,
    checkOut: data.checkOut,
    guests: Number(data.guests),

    guestFullName: String(
      data.guestFullName || ""
    ).trim(),

    guestPhone: String(
      data.guestPhone || ""
    ).trim(),

    // Voucher không bắt buộc
    voucherCode: String(
      data.voucherCode || ""
    ).trim().toUpperCase(),

    // BẮT BUỘC: gửi cho Backend
    paymentMethod
  };

  return apiRequest(
    "/api/bookings",
    {
      method: "POST",
      ...(token ? { token } : {}),
      body: JSON.stringify(requestBody)
    }
  );
}

// GET /api/bookings/my

export function getMySqlBookings(token) {
  return apiRequest(
    "/api/bookings/my",
    { token }
  );
}

// ==========================================
// 14. ADMIN - DASHBOARD
// ==========================================

// GET /api/dashboard/summary

export function getSqlDashboardStats(token) {
  return apiRequest(
    "/api/dashboard/summary",
    { token }
  );
}

// ==========================================
// 15. ADMIN - QUẢN LÝ KHÁCH HÀNG
// ==========================================

// GET /api/admin/users

export function getSqlAdminUsers(
  token,
  search = ""
) {
  const params = new URLSearchParams();

  if (search.trim()) {
    params.set("search", search.trim());
  }

  const query = params.toString();

  return apiRequest(
    `/api/admin/users${query ? `?${query}` : ""}`,
    { token }
  );
}

// ==========================================
// 16. ADMIN - QUẢN LÝ NHÂN VIÊN
// ==========================================

// GET /api/admin/staff

export function getAdminStaff(token) {
  return apiRequest(
    "/api/admin/staff",
    { token }
  );
}

// POST /api/admin/staff

export function createAdminStaff(
  token,
  data
) {
  return apiRequest(
    "/api/admin/staff",
    {
      method: "POST",
      token,
      body: JSON.stringify(data)
    }
  );
}

// PATCH /api/admin/staff/{id}/status

export function changeAdminStaffStatus(
  token,
  staffId,
  isActive
) {
  return apiRequest(
    `/api/admin/staff/${encodeURIComponent(staffId)}/status`,
    {
      method: "PATCH",
      token,
      body: JSON.stringify({
        isActive
      })
    }
  );
}

// ==========================================
// 17. CUSTOMER - HỦY ĐƠN
// ==========================================

// PATCH /api/bookings/{id}/cancel

export function cancelMySqlBooking(
  bookingId,
  token
) {
  return apiRequest(
    `/api/bookings/${encodeURIComponent(bookingId)}/cancel`,
    {
      method: "PATCH",
      token
    }
  );
}

// ==========================================
// 18. TRA CỨU ĐƠN KHÔNG ĐĂNG NHẬP
// ==========================================

// POST /api/bookings/lookup

export function lookupBooking(
  bookingId,
  guestPhone
) {
  return apiRequest(
    "/api/bookings/lookup",
    {
      method: "POST",
      body: JSON.stringify({
        bookingId: Number(bookingId),
        guestPhone: String(
          guestPhone || ""
        ).trim()
      })
    }
  );
}

// POST /api/bookings/lookup/cancel-request

export function requestCancelBookingByLookup(
  bookingId,
  guestPhone,
  reason = ""
) {
  return apiRequest(
    "/api/bookings/lookup/cancel-request",
    {
      method: "POST",
      body: JSON.stringify({
        bookingId: Number(bookingId),
        guestPhone: String(
          guestPhone || ""
        ).trim(),
        reason: String(reason || "").trim()
      })
    }
  );
}

// ==========================================
// 19. ADMIN - XÉT DUYỆT HỦY
// ==========================================

// PATCH /api/bookings/admin/{id}/approve-cancellation

export function approveAdminCancellation(
  id,
  token
) {
  return apiRequest(
    `/api/bookings/admin/${encodeURIComponent(id)}/approve-cancellation`,
    {
      method: "PATCH",
      token
    }
  );
}

// PATCH /api/bookings/admin/{id}/reject-cancellation

export function rejectAdminCancellation(
  id,
  token
) {
  return apiRequest(
    `/api/bookings/admin/${encodeURIComponent(id)}/reject-cancellation`,
    {
      method: "PATCH",
      token
    }
  );
}

// ==========================================
// 20. THANH TOÁN ONLINE QUA PAYOS
// ==========================================

/*
POST /api/payments/create

Chỉ gửi:
- bookingId
- guestPhone

Backend tự lấy giá thực tế từ SQL Server.
*/

export function createPayOSPayment(
  bookingId,
  guestPhone
) {
  return apiRequest(
    "/api/payments/create",
    {
      method: "POST",
      body: JSON.stringify({
        bookingId: Number(bookingId),
        guestPhone: String(
          guestPhone || ""
        ).trim()
      })
    }
  );
}

// ==========================================
// 21. KIỂM TRA TRẠNG THÁI THANH TOÁN
// ==========================================

/*
POST /api/payments/status

Frontend chỉ hiển thị đã thanh toán
khi Backend trả về paymentStatus = Paid.
*/

export function getPayOSPaymentStatus(
  bookingId,
  guestPhone
) {
  return apiRequest(
    "/api/payments/status",
    {
      method: "POST",
      body: JSON.stringify({
        bookingId: Number(bookingId),
        guestPhone: String(
          guestPhone || ""
        ).trim()
      })
    }
  );
}


/*
==========================================
22. ADMIN / STAFF - THU TIỀN TẠI KHÁCH SẠN
==========================================

POST /api/payments/admin/collect-at-hotel

Chỉ Admin và Staff có JWT hợp lệ.

Backend sẽ:
- Kiểm tra phương thức AtHotel
- Kiểm tra đơn chưa thanh toán
- Tự lấy số tiền từ SQL Server
- Ghi nhận nhân viên thu tiền
- Cập nhật voucher nếu có
- Trả về trạng thái Paid
*/

export function collectAtHotelPayment(
  bookingId,
  collectionNote = "",
  token = getAuthToken()
) {
  const id = Number(bookingId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Mã đặt phòng không hợp lệ.");
  }

  if (!token) {
    throw new Error(
      "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
    );
  }

  const note = String(collectionNote || "").trim();

  if (note.length > 500) {
    throw new Error(
      "Ghi chú thu tiền không được vượt quá 500 ký tự."
    );
  }

  return apiRequest(
    "/api/payments/admin/collect-at-hotel",
    {
      method: "POST",
      token,
      body: JSON.stringify({
        bookingId: id,
        collectionNote: note
      })
    }
  );
}
