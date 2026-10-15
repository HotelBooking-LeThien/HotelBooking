
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";

import {
  CalendarDays,
  Users,
  Wifi,
  ShieldCheck,
  BedDouble,
  RefreshCw,
  AlertCircle
} from "lucide-react";

import { getRoomTypes } from "../services/api";

// ==========================================
// HÀM LẤY NGÀY HÔM NAY THEO GIỜ ĐỊA PHƯƠNG
// ==========================================

function getToday() {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// ==========================================
// ĐỊNH DẠNG TIỀN
// ==========================================

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + "đ";
}

// ==========================================
// TRANG CHỦ HOTELBOOKING
// ==========================================

function Home() {
  const navigate = useNavigate();

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState("2");
  const [searchError, setSearchError] = useState("");

  const today = getToday();

  // ========================================
  // 1. LẤY LOẠI PHÒNG TỪ SQL SERVER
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
  // 2. TÌM KIẾM PHÒNG
  // ========================================

  function handleSearch(e) {
    e.preventDefault();
    setSearchError("");

    if (!checkIn || !checkOut) {
      setSearchError(
        "Vui lòng chọn ngày nhận và ngày trả phòng."
      );
      return;
    }

    if (checkIn < getToday()) {
      setSearchError(
        "Ngày nhận phòng không được ở trong quá khứ."
      );
      return;
    }

    if (checkOut <= checkIn) {
      setSearchError(
        "Ngày trả phòng phải sau ngày nhận phòng."
      );
      return;
    }

    const params = new URLSearchParams({
      checkIn,
      checkOut,
      guests
    });

    navigate(`/rooms?${params.toString()}`);
  }

  // ========================================
  // 3. GIAO DIỆN TRANG CHỦ
  // ========================================

  return (
    <main>

      {/* ================================== */}
      {/* BANNER */}
      {/* ================================== */}

      <section
        className="relative flex min-h-[540px] items-center bg-cover bg-center"
        style={{
          backgroundImage:
            "linear-gradient(rgba(10,20,35,.65),rgba(10,20,35,.65)), url('https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1800')"
        }}
      >
        <div className="mx-auto w-full max-w-7xl px-6 text-white">

          <p className="mb-4 font-semibold tracking-[0.3em] text-amber-400">
            WELCOME TO HOTELBOOKING
          </p>

          <h1 className="max-w-2xl text-4xl font-bold leading-tight md:text-6xl">
            Tận hưởng kỳ nghỉ hoàn hảo
          </h1>

          <p className="mt-6 max-w-xl text-lg text-gray-200">
            Khám phá không gian nghỉ dưỡng sang trọng,
            tiện nghi và dịch vụ tận tâm.
          </p>

          <Link
            to="/rooms"
            className="mt-8 inline-block rounded-lg bg-amber-500 px-7 py-3 font-semibold text-slate-900 hover:bg-amber-400"
          >
            Khám phá phòng nghỉ
          </Link>

        </div>
      </section>

      {/* ================================== */}
      {/* BIỂU MẪU TÌM PHÒNG */}
      {/* ================================== */}

      <section className="relative z-10 mx-auto -mt-12 max-w-6xl px-6">

        <form
          onSubmit={handleSearch}
          className="grid gap-4 rounded-xl bg-white p-6 shadow-xl md:grid-cols-4"
        >

          {/* NGÀY NHẬN PHÒNG */}
          <label className="block">
            <span className="mb-2 flex items-center gap-2 font-medium">
              <CalendarDays size={18} />
              Ngày nhận phòng
            </span>

            <input
              type="date"
              required
              min={today}
              value={checkIn}
              onChange={e => {
                const value = e.target.value;

                setCheckIn(value);
                setSearchError("");

                if (checkOut && checkOut <= value) {
                  setCheckOut("");
                }
              }}
              className="w-full rounded-lg border border-gray-300 p-3"
            />
          </label>

          {/* NGÀY TRẢ PHÒNG */}
          <label className="block">
            <span className="mb-2 flex items-center gap-2 font-medium">
              <CalendarDays size={18} />
              Ngày trả phòng
            </span>

            <input
              type="date"
              required
              min={checkIn || today}
              value={checkOut}
              onChange={e => {
                setCheckOut(e.target.value);
                setSearchError("");
              }}
              className="w-full rounded-lg border border-gray-300 p-3"
            />
          </label>

          {/* SỐ KHÁCH */}
          <label className="block">
            <span className="mb-2 flex items-center gap-2 font-medium">
              <Users size={18} />
              Số khách
            </span>

            <select
              value={guests}
              onChange={e => setGuests(e.target.value)}
              className="w-full rounded-lg border border-gray-300 p-3"
            >
              {[1, 2, 3, 4].map(n => (
                <option key={n} value={n}>
                  {n} khách
                </option>
              ))}
            </select>
          </label>

          {/* NÚT TÌM PHÒNG */}
          <button
            type="submit"
            className="self-end rounded-lg bg-amber-500 p-3 font-bold text-slate-900 hover:bg-amber-400"
          >
            Tìm phòng
          </button>

          {/* LỖI TÌM KIẾM */}
          {searchError && (
            <p
              role="alert"
              className="text-sm font-medium text-red-600 md:col-span-4"
            >
              {searchError}
            </p>
          )}

        </form>
      </section>

      {/* ================================== */}
      {/* DANH SÁCH PHÒNG NỔI BẬT */}
      {/* ================================== */}

      <section className="mx-auto max-w-7xl px-6 py-20">

        <div className="mb-10 text-center">
          <p className="font-semibold text-amber-600">
            KHÔNG GIAN NGHỈ DƯỠNG
          </p>

          <h2 className="mt-2 text-3xl font-bold">
            Phòng nghỉ nổi bật
          </h2>

          <p className="mt-3 text-gray-500">
            Các loại phòng được cập nhật trực tiếp
            từ hệ thống khách sạn.
          </p>
        </div>

        {/* ĐANG TẢI */}
        {loading && (
          <div className="py-16 text-center text-gray-500">
            <RefreshCw
              size={34}
              className="mx-auto mb-4 animate-spin text-amber-600"
            />

            Đang tải danh sách phòng...
          </div>
        )}

        {/* LỖI KẾT NỐI */}
        {!loading && error && (
          <div className="mx-auto max-w-xl rounded-xl border border-red-200 bg-red-50 p-6 text-center">

            <AlertCircle
              size={32}
              className="mx-auto mb-3 text-red-600"
            />

            <p className="font-semibold text-red-700">
              Không thể tải phòng nghỉ
            </p>

            <p className="mt-2 text-sm text-red-600">
              {error}
            </p>

            <button
              type="button"
              onClick={loadRooms}
              className="mt-5 rounded-lg bg-amber-500 px-5 py-2 font-semibold text-slate-900 hover:bg-amber-400"
            >
              Thử lại
            </button>

          </div>
        )}

        {/* DANH SÁCH PHÒNG SQL SERVER */}
        {!loading && !error && rooms.length > 0 && (
          <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">

            {rooms.map(room => (
              <article
                key={room.id}
                className="overflow-hidden rounded-xl bg-white shadow-md transition hover:-translate-y-1 hover:shadow-xl"
              >

                {/* ẢNH PHÒNG */}
                <div className="h-60 overflow-hidden bg-slate-100">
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
                        size={50}
                        className="text-gray-300"
                      />
                    </div>
                  )}
                </div>

                {/* THÔNG TIN PHÒNG */}
                <div className="p-6">

                  <h3 className="text-xl font-bold text-slate-900">
                    {room.name}
                  </h3>

                  <p className="mt-2 min-h-12 text-gray-500">
                    {room.description ||
                      "Phòng nghỉ đầy đủ tiện nghi."}
                  </p>

                  <div className="mt-3 flex items-center gap-4 text-sm text-gray-500">
                    <span>
                      {room.size}m²
                    </span>

                    <span>
                      Tối đa {room.capacity} khách
                    </span>
                  </div>

                  <p className="mt-4 text-xl font-bold text-amber-600">
                    {formatMoney(room.price)}

                    <span className="text-sm font-normal text-gray-500">
                      {" "}/ đêm
                    </span>
                  </p>

                  <Link
                    to={`/rooms/${room.id}`}
                    className="mt-5 block rounded-lg bg-slate-900 px-5 py-3 text-center font-semibold text-white hover:bg-slate-700"
                  >
                    Xem chi tiết
                  </Link>

                </div>
              </article>
            ))}

          </div>
        )}

        {/* KHÔNG CÓ PHÒNG */}
        {!loading && !error && rooms.length === 0 && (
          <div className="py-16 text-center">
            <BedDouble
              size={44}
              className="mx-auto mb-4 text-gray-400"
            />

            <p className="text-lg font-semibold text-slate-700">
              Hiện chưa có loại phòng nào.
            </p>

            <p className="mt-2 text-gray-500">
              Vui lòng quay lại sau.
            </p>
          </div>
        )}

      </section>

      {/* ================================== */}
      {/* TIỆN NGHI KHÁCH SẠN */}
      {/* ================================== */}

      <section className="bg-slate-100 px-6 py-16">
        <div className="mx-auto grid max-w-5xl gap-8 text-center md:grid-cols-2">

          <div>
            <Wifi
              className="mx-auto mb-3 text-amber-600"
              size={36}
            />

            <h3 className="text-xl font-bold">
              Tiện nghi hiện đại
            </h3>

            <p className="mt-2 text-gray-600">
              Không gian thoải mái cùng nhiều tiện ích.
            </p>
          </div>

          <div>
            <ShieldCheck
              className="mx-auto mb-3 text-amber-600"
              size={36}
            />

            <h3 className="text-xl font-bold">
              Đặt phòng thuận tiện
            </h3>

            <p className="mt-2 text-gray-600">
              Quy trình đặt phòng rõ ràng và dễ sử dụng.
            </p>
          </div>

        </div>
      </section>

    </main>
  );
}

export default Home;
