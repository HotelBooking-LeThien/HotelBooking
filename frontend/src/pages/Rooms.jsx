
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import {
  BedDouble,
  Users,
  Maximize2,
  RefreshCw,
  SearchX,
  AlertCircle
} from "lucide-react";

import { getRoomTypes } from "../services/api";

// ==========================================
// HÀM ĐỊNH DẠNG GIÁ
// ==========================================

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + "đ";
}

// ==========================================
// TRANG DANH SÁCH PHÒNG TỪ SQL SERVER
// ==========================================

function Rooms() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Số khách nhận từ URL.
  // Ví dụ: /rooms?guests=3
  const requestedGuests = Number(searchParams.get("guests"));

  const guests =
    Number.isInteger(requestedGuests) &&
    requestedGuests >= 1
      ? requestedGuests
      : 1;

  // ========================================
  // 1. LẤY DANH SÁCH LOẠI PHÒNG
  // ========================================

  async function loadRooms() {
    setLoading(true);
    setError("");

    try {
      const result = await getRoomTypes();

      setRooms(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(
        err.message ||
        "Không thể tải danh sách phòng từ máy chủ."
      );
      setRooms([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRooms();
  }, []);

  // ========================================
  // 2. LỌC THEO SỨC CHỨA
  // ========================================

  const filteredRooms = useMemo(() => {
    return rooms.filter(
      room => Number(room.capacity || 0) >= guests
    );
  }, [rooms, guests]);

  // ========================================
  // 3. THAY ĐỔI SỐ LƯỢNG KHÁCH
  // ========================================

  function handleGuestsChange(event) {
    const value = Number(event.target.value);

    const nextParams = new URLSearchParams(searchParams);

    nextParams.set("guests", String(value));

    setSearchParams(nextParams);
  }

  // ========================================
  // 4. GIAO DIỆN
  // ========================================

  return (
    <main className="mx-auto min-h-[65vh] max-w-7xl px-6 py-14">

      {/* TIÊU ĐỀ */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">
          Danh sách phòng nghỉ
        </h1>

        <p className="mt-3 text-gray-500">
          Khám phá các loại phòng phù hợp với nhu cầu
          của bạn tại HotelBooking.
        </p>
      </div>

      {/* BỘ LỌC */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 rounded-xl bg-white p-5 shadow-sm">

        <div>
          <label
            htmlFor="room-guests"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Số lượng khách
          </label>

          <select
            id="room-guests"
            value={guests}
            onChange={handleGuestsChange}
            className="min-w-48 rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-amber-500"
          >
            {Array.from(
              { length: Math.max(10, guests) },
              (_, index) => index + 1
            ).map(value => (
              <option key={value} value={value}>
                {value} khách
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4">
          <p className="text-sm text-gray-500">
            {!loading && !error
              ? `${filteredRooms.length} loại phòng phù hợp`
              : "Danh sách phòng"}
          </p>

          <button
            type="button"
            onClick={loadRooms}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? "animate-spin" : ""}
            />
            Làm mới
          </button>
        </div>
      </div>

      {/* THÔNG BÁO LỖI */}
      {error && (
        <div
          role="alert"
          className="mb-8 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-5 text-red-700"
        >
          <AlertCircle size={22} className="shrink-0" />

          <div>
            <p className="font-semibold">
              Không thể tải danh sách phòng
            </p>

            <p className="mt-1 text-sm">
              {error}
            </p>
          </div>
        </div>
      )}

      {/* LOADING */}
      {loading ? (
        <div className="py-20 text-center text-gray-500">
          <RefreshCw
            size={36}
            className="mx-auto mb-4 animate-spin text-amber-600"
          />

          Đang tải danh sách phòng từ SQL Server...
        </div>
      ) : (
        <>
          {/* DANH SÁCH PHÒNG */}
          <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">

            {filteredRooms.map(room => (
              <article
                key={room.id}
                className="overflow-hidden rounded-xl bg-white shadow-md transition-shadow hover:shadow-lg"
              >
                {/* HÌNH ẢNH */}
                <div className="h-56 overflow-hidden bg-slate-100">
                  {room.image ? (
                    <img
                      src={room.image}
                      alt={room.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <BedDouble
                        size={52}
                        className="text-slate-300"
                      />
                    </div>
                  )}
                </div>

                {/* THÔNG TIN */}
                <div className="p-6">
                  <h2 className="text-xl font-bold text-slate-900">
                    {room.name}
                  </h2>

                  <div className="mt-4 flex flex-wrap gap-4 text-sm text-gray-500">

                    <span className="flex items-center gap-2">
                      <Maximize2 size={17} />
                      {room.size}m²
                    </span>

                    <span className="flex items-center gap-2">
                      <Users size={17} />
                      Tối đa {room.capacity} khách
                    </span>

                  </div>

                  <p className="mt-5 text-2xl font-bold text-amber-600">
                    {formatMoney(room.price)}
                    <span className="ml-1 text-sm font-normal text-gray-500">
                      / đêm
                    </span>
                  </p>

                  
<Link
  to={{
    pathname: `/rooms/${room.id}`,
    search: searchParams.toString()
      ? `?${searchParams.toString()}`
      : ""
  }}
  className="mt-6 block rounded-lg bg-slate-900 p-3 text-center font-semibold text-white transition-colors hover:bg-slate-700"
>
  Xem chi tiết
</Link>

                </div>
              </article>
            ))}

          </div>

          {/* KHÔNG CÓ KẾT QUẢ */}
          {!error && filteredRooms.length === 0 && (
            <div className="py-20 text-center">
              <SearchX
                size={44}
                className="mx-auto mb-4 text-gray-400"
              />

              <h2 className="text-xl font-semibold text-slate-800">
                Không tìm thấy phòng phù hợp
              </h2>

              <p className="mt-3 text-gray-500">
                {rooms.length === 0
                  ? "Hiện chưa có loại phòng nào trong hệ thống."
                  : `Không có loại phòng nào đáp ứng ${guests} khách.`}
              </p>
            </div>
          )}
        </>
      )}

      {/* GHI CHÚ */}
      <p className="mt-8 text-sm text-gray-500">
        Giá phòng được cập nhật từ hệ thống khách sạn.
        Số phòng còn trống sẽ được kiểm tra theo ngày
        nhận phòng, ngày trả phòng và số lượng khách
        khi bạn tiến hành đặt phòng.
      </p>
    </main>
  );
}

export default Rooms;
