
import { rooms as initialRooms } from "../data/rooms";

const ROOMS_KEY = "hotel_room_types";
const USERS_KEY = "hotel_users";
const BOOKINGS_KEY = "hotel_bookings";

function read(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function getRooms() {
  return read(ROOMS_KEY, initialRooms);
}

export function addRoom(data) {
  const rooms = getRooms();

  const room = {
    ...data,
    id: Math.max(0, ...rooms.map(r => Number(r.id))) + 1
  };

  save(ROOMS_KEY, [...rooms, room]);
  return room;
}

export function updateRoom(id, data) {
  const rooms = getRooms().map(room =>
    Number(room.id) === Number(id)
      ? { ...room, ...data, id: Number(id) }
      : room
  );

  save(ROOMS_KEY, rooms);
}

export function deleteRoom(id) {
  const hasBookings = getAllBookings().some(
    booking => Number(booking.roomId) === Number(id)
  );

  if (hasBookings) {
    throw new Error(
      "Loại phòng đã có đơn đặt. Không thể xóa."
    );
  }

  save(
    ROOMS_KEY,
    getRooms().filter(room => Number(room.id) !== Number(id))
  );
}

export function getAllUsers() {
  return read(USERS_KEY);
}

export function getAllBookings() {
  return read(BOOKINGS_KEY).sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt)
  );
}

export function updateBookingStatus(id, status) {
  if (!["pending", "confirmed", "cancelled"].includes(status)) {
    throw new Error("Trạng thái không hợp lệ.");
  }

  const bookings = getAllBookings();
  const booking = bookings.find(b => b.id === id);

  if (!booking) {
    throw new Error("Không tìm thấy đơn đặt phòng.");
  }

  if (booking.status !== "pending") {
    throw new Error("Chỉ được xử lý đơn đang chờ xác nhận.");
  }

  booking.status = status;
  save(BOOKINGS_KEY, bookings);
}

export function getDashboardStats() {
  const rooms = getRooms();
  const users = getAllUsers();
  const bookings = getAllBookings();

  const confirmed = bookings.filter(
    b => b.status === "confirmed"
  );

  return {
    totalRooms: rooms.length,
    totalUsers: users.length,
    totalBookings: bookings.length,
    pendingBookings: bookings.filter(
      b => b.status === "pending"
    ).length,
    confirmedBookings: confirmed.length,
    cancelledBookings: bookings.filter(
      b => b.status === "cancelled"
    ).length,
    revenue: confirmed.reduce(
      (sum, b) => sum + b.total, 0
    )
  };
}
