
import { getRooms } from "./adminApi";

const USERS_KEY = "hotel_users";
const BOOKINGS_KEY = "hotel_bookings";
const SESSION_KEY = "hotel_session";

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}

function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function registerUser({ name, email, password }) {
  const users = read(USERS_KEY);
  const normalizedEmail = email.trim().toLowerCase();

  if (users.some((u) => u.email === normalizedEmail)) {
    throw new Error("Email đã được đăng ký.");
  }

  // Bản mô phỏng: không lưu mật khẩu.
  // Tài khoản chỉ dùng để kiểm tra luồng giao diện.
  const user = {
    id: crypto.randomUUID(),
    name: name.trim(),
    email: normalizedEmail
  };

  users.push(user);
  save(USERS_KEY, users);
  save(SESSION_KEY, user);
  return user;
}

export function loginUser({ email }) {
  const users = read(USERS_KEY);
  const user = users.find(
    (u) => u.email === email.trim().toLowerCase()
  );

  if (!user) {
    throw new Error("Không tìm thấy tài khoản mẫu.");
  }

  // Chỉ mô phỏng đăng nhập bằng email.
  save(SESSION_KEY, user);
  return user;
}

export function logoutUser() {
  localStorage.removeItem(SESSION_KEY);
}

export function createBooking(data) {
  const bookings = read(BOOKINGS_KEY);
  const room = getRooms().find(
  (r) => Number(r.id) === Number(data.roomId)
);

  if (!room) throw new Error("Không tìm thấy loại phòng.");
  if (!data.userId) throw new Error("Bạn cần đăng nhập.");

  const start = new Date(`${data.checkIn}T00:00:00`);
  const end = new Date(`${data.checkOut}T00:00:00`);
  const nights = Math.round((end - start) / 86400000);

  if (!Number.isFinite(nights) || nights <= 0) {
    throw new Error("Ngày nhận và trả phòng không hợp lệ.");
  }

  if (Number(data.guests) < 1 ||
      Number(data.guests) > room.capacity) {
    throw new Error("Số khách vượt quá sức chứa phòng.");
  }

  const booking = {
    id: crypto.randomUUID(),
    userId: data.userId,
    roomId: room.id,
    roomName: room.name,
    roomImage: room.image,
    checkIn: data.checkIn,
    checkOut: data.checkOut,
    guests: Number(data.guests),
    nights,
    total: nights * room.price,
    status: "pending",
    createdAt: new Date().toISOString()
  };

  bookings.push(booking);
  save(BOOKINGS_KEY, bookings);
  return booking;
}

export function getUserBookings(userId) {
  return read(BOOKINGS_KEY)
    .filter((booking) => booking.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function cancelBooking(bookingId, userId) {
  const bookings = read(BOOKINGS_KEY);
  const booking = bookings.find(
    (b) => b.id === bookingId && b.userId === userId
  );

  if (!booking) throw new Error("Không tìm thấy đơn đặt phòng.");
  if (booking.status !== "pending") {
    throw new Error("Không thể hủy đơn ở trạng thái này.");
  }

  booking.status = "cancelled";
  save(BOOKINGS_KEY, bookings);
}
