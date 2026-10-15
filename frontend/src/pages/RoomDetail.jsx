
import {
  useCallback,
  useEffect,
  useState
} from "react";

import {
  Link,
  useParams,
  useSearchParams
} from "react-router-dom";

import {
  ArrowLeft,
  BedDouble,
  Users,
  Maximize2,
  Wifi,
  Headset,
  RefreshCw,
  AlertCircle,
  CalendarCheck
} from "lucide-react";

import { getRoomTypeById } from "../services/api";

// ==========================================
// ĐỊNH DẠNG TIỀN
// ==========================================

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + "đ";
}

// ==========================================
// TRANG CHI TIẾT LOẠI PHÒNG
// ==========================================

function RoomDetail() {
  const { id } = useParams();

  // Nhận ngày nhận, ngày trả, số khách từ URL
  const [searchParams] = useSearchParams();

  // Ví dụ: checkIn=2026-10-20&checkOut=2026-10-22&guests=2
  const bookingSearch = searchParams.toString();

  // Đường dẫn giữ nguyên thông tin tìm kiếm
  const roomsLink = {
    pathname: "/rooms",
    search: bookingSearch ? `?${bookingSearch}` : ""
  };

  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ========================================
  // 1. LẤY LOẠI PHÒNG TỪ SQL SERVER
  // ========================================

  const loadRoom = useCallback(async () => {
    setLoading(true);
    setError("");
    setRoom(null);

    try {
      const roomTypeId = Number(id);

      if (
        !Number.isInteger(roomTypeId) ||
        roomTypeId <= 0
      ) {
        throw new Error("Mã loại phòng không hợp lệ.");
      }

      const result = await getRoomTypeById(roomTypeId);

      if (!result || !result.id) {
        throw new Error("Không tìm thấy loại phòng này.");
      }

      setRoom(result);
    } catch (err) {
      setError(
        err.message || "Không thể tải thông tin phòng."
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadRoom();
  }, [loadRoom]);

  // ========================================
  // 2. TRẠNG THÁI ĐANG TẢI
  // ========================================

  if (loading) {
    return (
      <main className="flex min-h-[65vh] flex-col items-center justify-center gap-4 bg-slate-50 px-6">
        <RefreshCw
          size={36}
          className="animate-spin text-amber-600"
        />

        <p className="text-gray-600">
          Đang tải thông tin phòng từ SQL Server...
        </p>
      </main>
    );
  }

  // ========================================
  // 3. LỖI API / KHÔNG TÌM THẤY
  // ========================================

  if (error || !room) {
    return (
      <main className="flex min-h-[65vh] items-center justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-lg rounded-2xl bg-white p-8 text-center shadow-sm">

          <AlertCircle
            size={44}
            className="mx-auto text-red-500"
          />

          <h1 className="mt-5 text-2xl font-bold text-slate-900">
            Không thể hiển thị phòng
          </h1>

          <p className="mt-3 text-gray-600">
            {error || "Không tìm thấy loại phòng."}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={loadRoom}
              className="rounded-lg bg-amber-500 px-5 py-3 font-semibold text-slate-900 hover:bg-amber-400"
            >
              Thử lại
            </button>

            <Link
              to={roomsLink}
              className="rounded-lg border border-gray-300 px-5 py-3 font-semibold text-slate-700 hover:bg-gray-50"
            >
              Danh sách phòng
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ========================================
  // 4. ĐƯỜNG DẪN ĐẶT PHÒNG
  // ========================================

  // room.id ở đây chính là RoomType.Id
  const bookingLink = {
    pathname: `/booking/${room.id}`,
    search: bookingSearch ? `?${bookingSearch}` : ""
  };

  const checkIn = searchParams.get("checkIn");
  const checkOut = searchParams.get("checkOut");
  const guests = searchParams.get("guests");

  // ========================================
  // 5. GIAO DIỆN CHI TIẾT PHÒNG
  // ========================================

  return (
    <main className="mx-auto min-h-[65vh] max-w-6xl px-6 py-14">

      {/* QUAY LẠI DANH SÁCH PHÒNG */}
      <Link
        to={roomsLink}
        className="inline-flex items-center gap-2 font-medium text-amber-600 hover:text-amber-700"
      >
        <ArrowLeft size={18} />
        Quay lại danh sách phòng
      </Link>

      {/* TÊN LOẠI PHÒNG */}
      <div className="mt-7">
        <h1 className="text-4xl font-bold text-slate-900">
          {room.name}
        </h1>

        <p className="mt-3 text-gray-500">
          Khám phá không gian nghỉ dưỡng tại HotelBooking
        </p>
      </div>

      {/* HÌNH ẢNH */}
      <div className="mt-8 overflow-hidden rounded-xl bg-slate-100">
        {room.image ? (
          <img
            src={room.image}
            alt={room.name}
            className="h-[420px] w-full object-cover"
          />
        ) : (
          <div className="flex h-[420px] items-center justify-center">
            <BedDouble
              size={80}
              className="text-slate-300"
            />
          </div>
        )}
      </div>

      {/* NỘI DUNG */}
      <div className="mt-10 grid gap-10 md:grid-cols-3">

        {/* THÔNG TIN BÊN TRÁI */}
        <div className="md:col-span-2">

          <h2 className="text-2xl font-bold text-slate-900">
            Thông tin phòng
          </h2>

          <p className="mt-4 leading-7 text-gray-600">
            {room.description ||
              "Phòng nghỉ tiện nghi tại HotelBooking."}
          </p>

          {/* DIỆN TÍCH VÀ SỨC CHỨA */}
          <div className="mt-6 flex flex-wrap gap-4">

            <div className="flex items-center gap-3 rounded-lg bg-slate-100 px-4 py-3">
              <Maximize2
                size={21}
                className="text-amber-600"
              />

              <span>
                Diện tích:{" "}
                <strong>{room.size}m²</strong>
              </span>
            </div>

            <div className="flex items-center gap-3 rounded-lg bg-slate-100 px-4 py-3">
              <Users
                size={21}
                className="text-amber-600"
              />

              <span>
                Tối đa{" "}
                <strong>{room.capacity} khách</strong>
              </span>
            </div>

          </div>

          {/* TIỆN ÍCH CHUNG */}
          <h3 className="mt-9 text-xl font-bold text-slate-900">
            Dịch vụ và tiện ích
          </h3>

          <p className="mt-2 text-sm text-gray-500">
            Các dịch vụ dưới đây mang tính giới thiệu.
            Tiện nghi riêng của từng loại phòng chưa
            được quản lý trong cơ sở dữ liệu.
          </p>

          <div className="mt-4 flex flex-wrap gap-3">

            <span className="flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-3">
              <Wifi
                size={19}
                className="text-amber-600"
              />
              Wi-Fi
            </span>

            <span className="flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-3">
              <Headset
                size={19}
                className="text-amber-600"
              />
              Hỗ trợ lễ tân
            </span>

          </div>

        </div>

        {/* BÊN PHẢI: ĐẶT PHÒNG */}
        <aside className="h-fit rounded-xl bg-white p-6 shadow-md">

          <p className="text-sm text-gray-500">
            Giá mỗi đêm
          </p>

          <p className="mt-2 text-3xl font-bold text-amber-600">
            {formatMoney(room.price)}
          </p>

          <p className="mt-3 text-sm text-gray-500">
            Giá đặt phòng cuối cùng sẽ được tính
            theo số đêm lưu trú.
          </p>

          {/* THÔNG TIN ĐÃ TÌM KIẾM */}
          {checkIn && checkOut && (
            <div className="mt-5 rounded-lg bg-slate-50 p-4">

              <p className="mb-3 text-sm font-semibold text-slate-800">
                Thông tin bạn đã chọn
              </p>

              <div className="space-y-2 text-sm text-gray-600">

                <p>
                  <strong>Nhận phòng:</strong>{" "}
                  {checkIn}
                </p>

                <p>
                  <strong>Trả phòng:</strong>{" "}
                  {checkOut}
                </p>

                {guests && (
                  <p>
                    <strong>Số khách:</strong>{" "}
                    {guests}
                  </p>
                )}

              </div>
            </div>
          )}

          {/* NÚT ĐẶT PHÒNG */}
          <Link
            to={bookingLink}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 p-3 text-center font-bold text-slate-900 hover:bg-amber-400"
          >
            <CalendarCheck size={20} />
            Đặt phòng ngay
          </Link>

          <p className="mt-4 text-center text-xs text-gray-500">
            Tình trạng phòng trống sẽ được xác minh
            khi chọn ngày nhận và ngày trả phòng.
          </p>

        </aside>
      </div>
    </main>
  );
}

export default RoomDetail;
