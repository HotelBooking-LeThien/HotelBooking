

import { useEffect, useRef, useState } from "react";

import {

  Link,

  useParams,

  useSearchParams

} from "react-router-dom";

import {

  CalendarDays,

  Users,

  BedDouble,

  CheckCircle2,

  Phone,

  UserRound,

  ClipboardList

} from "lucide-react";

import {

  getRoomTypeById,

  checkRoomAvailability,

  createSqlBooking,

  createPayOSPayment,

  getAuthToken

} from "../services/api";

import { useAuth } from "../context/AuthContext";

// ==========================================

// HÀM HỖ TRỢ

// ==========================================

function getToday() {

  const now = new Date();

  const year = now.getFullYear();

  const month = String(now.getMonth() + 1).padStart(2, "0");

  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;

}

function isValidDate(value) {

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) {

    return false;

  }

  const time = Date.parse(`${value}T00:00:00Z`);

  return (

    Number.isFinite(time) &&

    new Date(time).toISOString().slice(0, 10) === value

  );

}

function formatMoney(value) {

  return Number(value || 0).toLocaleString("vi-VN") + "đ";

}

function isValidPhone(value) {

  return /^0[0-9]{9}$/.test(value);

}

// ==========================================

// TRANG ĐẶT PHÒNG

// ==========================================

function Booking() {

  const { roomId } = useParams();

  const [searchParams] = useSearchParams();

  const { user } = useAuth();

  const roomTypeId = Number(roomId);

  const urlCheckIn = searchParams.get("checkIn") || "";

  const urlCheckOut = searchParams.get("checkOut") || "";

  const urlGuests = Number(searchParams.get("guests") || 1);

  const initialCheckIn =

    isValidDate(urlCheckIn) && urlCheckIn >= getToday()

      ? urlCheckIn

      : "";

  const initialCheckOut =

    isValidDate(urlCheckOut) &&

    initialCheckIn &&

    urlCheckOut > initialCheckIn

      ? urlCheckOut

      : "";

  const initialGuests =

    Number.isInteger(urlGuests) && urlGuests >= 1

      ? urlGuests

      : 1;

  // Thông tin phòng

  const [room, setRoom] = useState(null);

  const [loadingRoom, setLoadingRoom] = useState(true);

  // Thông tin lưu trú

  const [checkIn, setCheckIn] = useState(initialCheckIn);

  const [checkOut, setCheckOut] = useState(initialCheckOut);

  const [guests, setGuests] = useState(initialGuests);

  // Thông tin người đặt

  const [guestFullName, setGuestFullName] = useState("");

  const [guestPhone, setGuestPhone] = useState("");

  // Kiểm tra phòng trống

  const [availability, setAvailability] = useState(null);

  const [checking, setChecking] = useState(false);

  const [checkedKey, setCheckedKey] = useState("");

  const requestVersion = useRef(0);

  // Gửi đơn

  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");

  const [successBooking, setSuccessBooking] = useState(null);

  const [paying, setPaying] = useState(false);

  const [paymentError, setPaymentError] = useState("");

  const [voucherCode, setVoucherCode] = useState("");
  // Hai hình thức: payOS hoặc thanh toán khi đến khách sạn.
  const [paymentMethod, setPaymentMethod] = useState("PayOS");

  const today = getToday();

  const bookingKey =

    `${roomTypeId}|${checkIn}|${checkOut}|${guests}`;

  const capacity = Math.max(

    1,

    Number(room?.capacity || 1)

  );

  // ========================================

  // 1. LẤY THÔNG TIN LOẠI PHÒNG

  // ========================================

  useEffect(() => {

    let active = true;

    async function loadRoom() {

      setLoadingRoom(true);

      setError("");

      setRoom(null);

      try {

        if (

          !Number.isInteger(roomTypeId) ||

          roomTypeId <= 0

        ) {

          throw new Error("Mã loại phòng không hợp lệ.");

        }

        const data = await getRoomTypeById(roomTypeId);

        if (!data || !data.id) {

          throw new Error("Không tìm thấy loại phòng.");

        }

        if (active) {

          setRoom(data);

        }

      } catch (err) {

        if (active) {

          setError(

            err.message || "Không thể tải thông tin phòng."

          );

        }

      } finally {

        if (active) {

          setLoadingRoom(false);

        }

      }

    }

    loadRoom();

    return () => {

      active = false;

    };

  }, [roomTypeId]);

  // ========================================

  // 2. ĐỒNG BỘ THÔNG TIN TỪ URL

  // ========================================

  useEffect(() => {

    const nextCheckIn =

      isValidDate(urlCheckIn) &&

      urlCheckIn >= getToday()

        ? urlCheckIn

        : "";

    const nextCheckOut =

      isValidDate(urlCheckOut) &&

      nextCheckIn &&

      urlCheckOut > nextCheckIn

        ? urlCheckOut

        : "";

    const nextGuests =

      Number.isInteger(urlGuests) && urlGuests >= 1

        ? urlGuests

        : 1;

    setCheckIn(nextCheckIn);

    setCheckOut(nextCheckOut);

    setGuests(nextGuests);

  }, [

    roomTypeId,

    urlCheckIn,

    urlCheckOut,

    urlGuests

  ]);

  // ========================================

  // 3. TÍNH TIỀN DỰ KIẾN

  // ========================================

  const nights =

    isValidDate(checkIn) &&

    isValidDate(checkOut) &&

    checkOut > checkIn

      ? Math.round(

          (

            Date.parse(`${checkOut}T00:00:00Z`) -

            Date.parse(`${checkIn}T00:00:00Z`)

          ) / 86400000

        )

      : 0;

  const estimatedTotal =

    nights * Number(room?.price || 0);

  // ========================================

  // 4. XÓA KẾT QUẢ KIỂM TRA CŨ

  // ========================================

  useEffect(() => {

    requestVersion.current += 1;

    setAvailability(null);

    setCheckedKey("");

    setChecking(false);

  }, [bookingKey]);

  // ========================================

  // 5. KIỂM TRA PHÒNG TRỐNG

  // ========================================

  async function handleCheckAvailability() {

    if (

      checking ||

      submitting ||

      successBooking ||

      !room

    ) {

      return;

    }

    setError("");

    setAvailability(null);

    setCheckedKey("");

    if (

      !isValidDate(checkIn) ||

      !isValidDate(checkOut) ||

      checkIn < getToday() ||

      checkOut <= checkIn

    ) {

      setError("Vui lòng chọn khoảng ngày hợp lệ.");

      return;

    }

    if (

      !Number.isInteger(guests) ||

      guests < 1 ||

      guests > capacity

    ) {

      setError(

        "Số khách vượt quá sức chứa của loại phòng."

      );

      return;

    }

    const version = ++requestVersion.current;

    const currentKey = bookingKey;

    setChecking(true);

    try {

      const result = await checkRoomAvailability({

        roomTypeId,

        checkIn,

        checkOut,

        guests

      });

      if (requestVersion.current !== version) {

        return;

      }

      setAvailability(result);

      setCheckedKey(currentKey);

      if (!result?.isAvailable) {

        setError(

          "Loại phòng này đã hết chỗ trong khoảng ngày bạn chọn."

        );

      }

    } catch (err) {

      if (requestVersion.current !== version) {

        return;

      }

      setError(

        err.message || "Không thể kiểm tra phòng trống."

      );

    } finally {

      if (requestVersion.current === version) {

        setChecking(false);

      }

    }

  }

  const isAvailabilityValid =

    checkedKey === bookingKey &&

    availability?.isAvailable === true;

  // ========================================

  // 6. TẠO ĐƠN ĐẶT PHÒNG

  // ========================================

  async function handleBooking(event) {

    event.preventDefault();

    if (submitting || checking || successBooking) {

      return;

    }

    setError("");

    // Admin/Staff không đặt phòng bằng form Customer.

    // Khách chưa đăng nhập được phép đặt.

    if (user && user.role !== "Customer") {

      setError(

        "Vui lòng sử dụng tài khoản Customer hoặc đăng xuất để đặt phòng."

      );

      return;

    }

    const fullName = guestFullName.trim();

    const phone = guestPhone.trim();

    if (fullName.length < 2 || fullName.length > 150) {

      setError(

        "Họ tên người đặt phải từ 2 đến 150 ký tự."

      );

      return;

    }

    if (!isValidPhone(phone)) {

      setError(

        "Số điện thoại phải có 10 chữ số và bắt đầu bằng 0."

      );

      return;

    }

    if (!room) {

      setError("Không tìm thấy loại phòng.");

      return;

    }

    if (

      !isValidDate(checkIn) ||

      !isValidDate(checkOut) ||

      checkIn < getToday() ||

      checkOut <= checkIn

    ) {

      setError("Vui lòng chọn ngày lưu trú hợp lệ.");

      return;

    }

    if (

      !Number.isInteger(guests) ||

      guests < 1 ||

      guests > capacity

    ) {

      setError("Số lượng khách không hợp lệ.");

      return;

    }

    if (!isAvailabilityValid) {

      setError(

        "Vui lòng kiểm tra phòng trống trước khi đặt."

      );

      return;

    }

    // Khách vãng lai: không gửi JWT.

    // Customer đã đăng nhập: gửi JWT để lưu UserId.

    const token =

      user?.role === "Customer"

        ? getAuthToken()

        : undefined;

    if (user?.role === "Customer" && !token) {

      setError(

        "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."

      );

      return;

    }

    setSubmitting(true);

    try {

const result = await createSqlBooking(

  {

    roomTypeId,

    checkIn,

    checkOut,

    guests,

    guestFullName: fullName,

    guestPhone: phone,

    voucherCode: voucherCode.trim(),
    paymentMethod

  },

  token

);

      const createdBooking = result?.booking;

      if (!createdBooking?.id) {

        throw new Error(

          "Backend chưa trả về mã đơn đặt phòng."

        );

      }

      // Hiển thị thành công ngay trên trang.

      // Không chuyển khách vãng lai sang /my-bookings.

      // Giao diện dùng lại lựa chọn; nguồn dữ liệu chính là SQL Server.
      sessionStorage.setItem(
        `hotel_payment_method_${createdBooking.id}`,
        paymentMethod
      );
      setSuccessBooking(createdBooking);

      setError("");

    } catch (err) {

      setError(

        err.message || "Không thể tạo đơn đặt phòng."

      );

      if (err.status === 409) {

        setAvailability(null);

        setCheckedKey("");

      }

    } finally {

      setSubmitting(false);

    }

  }

  // Thanh toán online chỉ được khởi tạo khi khách chọn payOS.
  // Không dùng URL quay về làm bằng chứng đã thanh toán.
  async function handlePayOSPayment() {
    if (!successBooking?.id || paying) return;

    setPaying(true);
    setPaymentError("");

    try {
      const result = await createPayOSPayment(
        successBooking.id,
        successBooking.guestPhone || guestPhone.trim()
      );

      const checkoutUrl = result?.checkoutUrl;
      if (!checkoutUrl || !/^https:\/\//i.test(checkoutUrl)) {
        throw new Error("Backend chưa trả về liên kết thanh toán HTTPS hợp lệ.");
      }

      sessionStorage.setItem(
        `hotel_payment_phone_${successBooking.id}`,
        successBooking.guestPhone || guestPhone.trim()
      );

      window.location.assign(checkoutUrl);
    } catch (err) {
      setPaymentError(err.message || "Không thể tạo liên kết thanh toán payOS.");
      setPaying(false);
    }
  }

  // ========================================

  // 7. TRẠNG THÁI TẢI

  // ========================================

  if (loadingRoom) {

    return (

      <main className="p-12 text-center">

        Đang tải thông tin phòng từ SQL Server...

      </main>

    );

  }

  if (!room) {

    return (

      <main className="p-12 text-center">

        <h1 className="text-2xl font-bold">

          Không tìm thấy loại phòng

        </h1>

        <p className="mt-3 text-red-600">

          {error}

        </p>

        <Link

          to="/rooms"

          className="mt-4 inline-block text-amber-600"

        >

          Quay lại danh sách phòng

        </Link>

      </main>

    );

  }

  // ========================================

  // 8. ĐẶT PHÒNG THÀNH CÔNG

  // ========================================

  if (successBooking) {

    return (

      <main className="mx-auto max-w-3xl px-6 py-16">

        <div className="rounded-2xl bg-white p-8 text-center shadow-lg">

          <CheckCircle2

            size={64}

            className="mx-auto text-green-600"

          />

          <h1 className="mt-5 text-3xl font-bold">

            Đặt phòng thành công!

          </h1>

          <p className="mt-3 text-gray-600">

            Yêu cầu của bạn đã được ghi nhận

            và đang chờ khách sạn xác nhận.

          </p>

          <div className="mt-8 rounded-xl bg-amber-50 p-6">

            <p className="text-sm text-gray-600">

              Mã đặt phòng của bạn

            </p>

            <p className="mt-2 text-4xl font-bold text-amber-700">

              #{successBooking.id}

            </p>

            <p className="mt-3 text-sm text-gray-600">

              Vui lòng lưu lại mã đặt phòng này

              để tra cứu khi cần.

            </p>

          </div>

          <div className="mt-7 space-y-3 text-left">

            <p>

              <strong>Người đặt: </strong>

              {successBooking.guestFullName}

            </p>

            <p>

              <strong>Số điện thoại: </strong>

              {successBooking.guestPhone}

            </p>

            <p>

              <strong>Loại phòng: </strong>

              {successBooking.roomTypeName || room.name}

            </p>

            <p>

              <strong>Nhận phòng: </strong>

              {successBooking.checkIn}

            </p>

            <p>

              <strong>Trả phòng: </strong>

              {successBooking.checkOut}

            </p>

            <p>

              <strong>Tổng tiền: </strong>

              {formatMoney(successBooking.totalAmount)}

            </p>

            <p>

              <strong>Trạng thái: </strong>

              <span className="font-semibold text-amber-700">

                Chờ xác nhận

              </span>

            </p>

          </div>

            <section className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-6 text-left">
              <h2 className="text-xl font-bold text-slate-900">Hình thức thanh toán</h2>
              <p className="mt-2 text-sm text-gray-700">
                Bạn đã chọn: <strong>{paymentMethod === "PayOS" ? "Thanh toán trực tuyến qua payOS" : "Thanh toán tại khách sạn"}</strong>
              </p>
              <p className="mt-3 text-sm text-gray-600">Tổng tiền theo đơn đặt phòng</p>
              <p className="mt-1 text-3xl font-bold text-amber-700">
                {formatMoney(successBooking.totalAmount)}
              </p>

              {paymentMethod === "PayOS" ? (
                <>
                  <p className="mt-3 text-sm text-gray-700">
                    Đơn chưa được xác nhận thanh toán. Chỉ webhook đã xác minh
                    và Backend mới xác nhận tiền đã nhận.
                  </p>
                  {paymentError && (
                    <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                      {paymentError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handlePayOSPayment}
                    disabled={paying}
                    className="mt-5 w-full rounded-lg bg-amber-500 px-6 py-4 font-bold text-slate-900 hover:bg-amber-400 disabled:opacity-50"
                  >
                    {paying ? "Đang tạo liên kết thanh toán..." : "Thanh toán ngay qua payOS"}
                  </button>
                </>
              ) : (
                <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
                  <p className="font-semibold">Bạn dự định thanh toán tại khách sạn.</p>
                  <p className="mt-2">
                    Đơn đặt phòng vẫn đang chờ khách sạn xác nhận và chưa được
                    ghi nhận là đã thanh toán. Vui lòng cung cấp mã đặt phòng khi đến.
                  </p>
                  <p className="mt-2">
                    Hình thức thanh toán đã được gửi về Backend khi đặt phòng.
                    Nhân viên sẽ xác nhận thu tiền tại quầy.
                  </p>
                </div>
              )}
            </section>

          <div className="mt-8 flex flex-wrap justify-center gap-3">

            <Link

              to="/rooms"

              className="rounded-lg bg-amber-500 px-6 py-3 font-semibold text-slate-900 hover:bg-amber-400"

            >

              Xem các phòng khác

            </Link>

            {user?.role === "Customer" && (

              <Link

                to="/my-bookings"

                className="rounded-lg border px-6 py-3 font-semibold hover:bg-gray-50"

              >

                Đơn của tôi

              </Link>

            )}

          </div>

        </div>

      </main>

    );

  }

  // ========================================

  // 9. GIAO DIỆN ĐẶT PHÒNG

  // ========================================

  return (

    <main className="mx-auto max-w-6xl px-6 py-14">

      <h1 className="mb-3 text-3xl font-bold">

        Xác nhận đặt phòng

      </h1>

      <p className="mb-8 text-gray-600">

        Bạn có thể đặt phòng mà không cần đăng nhập.

      </p>

      <div className="grid gap-10 md:grid-cols-3">

        {/* FORM ĐẶT PHÒNG */}

        <form

          onSubmit={handleBooking}

          className="rounded-xl bg-white p-7 shadow-md md:col-span-2"

        >

          <h2 className="mb-6 flex items-center gap-2 text-xl font-bold">

            <CalendarDays className="text-amber-600" />

            Thông tin lưu trú

          </h2>

          {error && (

            <p

              role="alert"

              className="mb-5 rounded-lg bg-red-50 p-3 text-red-600"

            >

              {error}

            </p>

          )}

          {/* NGÀY NHẬN / TRẢ PHÒNG */}

          <div className="grid gap-5 md:grid-cols-2">

            <label>

              <span>Ngày nhận phòng *</span>

              <input

                required

                type="date"

                min={today}

                value={checkIn}

                disabled={submitting}

                onChange={(event) => {

                  const value = event.target.value;

                  setCheckIn(value);

                  if (checkOut && checkOut <= value) {

                    setCheckOut("");

                  }

                }}

                className="mt-2 w-full rounded-lg border p-3"

              />

            </label>

            <label>

              <span>Ngày trả phòng *</span>

              <input

                required

                type="date"

                min={checkIn || today}

                value={checkOut}

                disabled={submitting}

                onChange={(event) =>

                  setCheckOut(event.target.value)

                }

                className="mt-2 w-full rounded-lg border p-3"

              />

            </label>

          </div>

          {/* SỐ KHÁCH */}

          <label className="mt-6 block">

            <span className="flex items-center gap-2">

              <Users size={18} />

              Số lượng khách

            </span>

            <select

              value={guests}

              disabled={submitting}

              onChange={(event) =>

                setGuests(Number(event.target.value))

              }

              className="mt-2 w-full rounded-lg border p-3"

            >

              {Array.from(

                { length: capacity },

                (_, index) => index + 1

              ).map((number) => (

                <option key={number} value={number}>

                  {number} khách

                </option>

              ))}

              {guests > capacity && (

                <option value={guests}>

                  {guests} khách (vượt sức chứa)

                </option>

              )}

            </select>

          </label>

          {guests > capacity && (

            <p className="mt-2 text-sm text-red-600">

              Loại phòng này tối đa {capacity} khách.

              Vui lòng chọn lại số người.

            </p>

          )}

          {/* THÔNG TIN LIÊN HỆ */}

          <div className="mt-8 border-t pt-7">

            <h2 className="mb-5 flex items-center gap-2 text-xl font-bold">

              <UserRound className="text-amber-600" />

              Thông tin người đặt phòng

            </h2>

            <label className="block">

              <span>Họ và tên người đặt *</span>

              <div className="relative mt-2">

                <UserRound

                  size={19}

                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"

                />

                <input

                  required

                  type="text"

                  minLength={2}

                  maxLength={150}

                  autoComplete="name"

                  value={guestFullName}

                  disabled={submitting}

                  onChange={(event) =>

                    setGuestFullName(event.target.value)

                  }

                  placeholder="Ví dụ: Nguyễn Văn A"

                  className="w-full rounded-lg border p-3 pl-11"

                />

              </div>

            </label>

            <label className="mt-5 block">

              <span>Số điện thoại liên hệ *</span>

              <div className="relative mt-2">

                <Phone

                  size={19}

                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"

                />

                <input

                  required

                  type="tel"

                  inputMode="numeric"

                  autoComplete="tel"

                  maxLength={10}

                  pattern="0[0-9]{9}"

                  title="Nhập 10 chữ số, bắt đầu bằng 0"

                  value={guestPhone}

                  disabled={submitting}

                  onChange={(event) =>

                    setGuestPhone(

                      event.target.value.replace(/\D/g, "")

                    )

                  }

                  placeholder="Ví dụ: 0912345678"

                  className="w-full rounded-lg border p-3 pl-11"

                />

              </div>

              <p className="mt-2 text-sm text-gray-500">

                Khách sạn sẽ dùng số điện thoại này

                để liên hệ xác nhận đặt phòng.

              </p>

            </label>

            {!user && (

              <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">

                Bạn đang đặt phòng với tư cách khách vãng lai.

                Không cần tạo tài khoản.

              </p>

            )}

            {user?.role === "Customer" && (

              <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">

                Đơn đặt phòng này sẽ được liên kết

                với tài khoản đang đăng nhập của bạn.

              </p>

            )}

          </div>

          {/* MÃ ƯU ĐÃI (BACKEND KIỂM TRA KHI TẠO ĐƠN) */}

          <label className="mt-6 block">

            <span>Mã giảm giá (nếu có)</span>

            <input

              type="text"

              maxLength={50}

              value={voucherCode}

              disabled={submitting}

              onChange={(event) => setVoucherCode(event.target.value.toUpperCase())}

              placeholder="Ví dụ: WELCOME10"

              className="mt-2 w-full rounded-lg border p-3"

            />

            <span className="mt-1 block text-xs text-gray-500">

              Voucher sẽ được Backend xác thực khi đặt phòng. Giá cuối cùng theo đơn tạo thành công.

            </span>

          </label>

{/* KIỂM TRA PHÒNG TRỐNG */}

          <button

            type="button"

            onClick={handleCheckAvailability}

            disabled={

              checking ||

              submitting ||

              nights <= 0 ||

              guests > capacity

            }

            className="mt-7 w-full rounded-lg border-2 border-amber-500 p-3 font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-50"

          >

            {checking

              ? "Đang kiểm tra..."

              : "Kiểm tra phòng trống"}

          </button>

          {/* KẾT QUẢ KIỂM TRA */}

          {availability &&

            checkedKey === bookingKey && (

              <div

                className={`mt-5 rounded-lg p-4 ${

                  availability.isAvailable

                    ? "bg-green-50 text-green-800"

                    : "bg-red-50 text-red-700"

                }`}

              >

                {availability.isAvailable ? (

                  <p className="flex items-center gap-2 font-semibold">

                    <CheckCircle2 size={20} />

                    Còn {availability.availableRooms} phòng

                    trong khoảng ngày đã chọn.

                  </p>

                ) : (

                  <p>

                    Loại phòng này hiện không còn chỗ.

                  </p>

                )}

              </div>

            )}

                      {/* CHỌN HÌNH THỨC THANH TOÁN */}
            <fieldset className="mt-7 rounded-xl border border-gray-200 p-5">
              <legend className="px-2 text-lg font-bold text-slate-900">
                Chọn hình thức thanh toán
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${paymentMethod === "PayOS" ? "border-amber-500 bg-amber-50" : "border-gray-200"}`}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="PayOS"
                    checked={paymentMethod === "PayOS"}
                    onChange={() => setPaymentMethod("PayOS")}
                    disabled={submitting}
                    className="mt-1"
                  />
                  <span>
                    <strong className="block">Thanh toán trực tuyến</strong>
                    <span className="mt-1 block text-sm text-gray-600">
                      Nhận link thanh toán payOS sau khi đặt phòng.
                    </span>
                  </span>
                </label>
                <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${paymentMethod === "AtHotel" ? "border-amber-500 bg-amber-50" : "border-gray-200"}`}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="AtHotel"
                    checked={paymentMethod === "AtHotel"}
                    onChange={() => setPaymentMethod("AtHotel")}
                    disabled={submitting}
                    className="mt-1"
                  />
                  <span>
                    <strong className="block">Thanh toán tại khách sạn</strong>
                    <span className="mt-1 block text-sm text-gray-600">
                      Không tạo giao dịch payOS. Đơn chờ khách sạn xác nhận.
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>

{/* GỬI ĐƠN */}

          <button

            type="submit"

            disabled={

              submitting ||

              checking ||

              nights <= 0 ||

              !isAvailabilityValid ||

              !guestFullName.trim() ||

              !isValidPhone(guestPhone.trim())

            }

            className="mt-5 w-full rounded-lg bg-amber-500 p-4 font-bold text-slate-900 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"

          >

            {submitting

              ? "Đang gửi yêu cầu..."

              : "Gửi yêu cầu đặt phòng"}

          </button>

          <p className="mt-3 text-center text-sm text-gray-500">

            <ClipboardList

              size={15}

              className="mr-1 inline"

            />

            Đơn đặt phòng sẽ ở trạng thái chờ xác nhận

            cho đến khi khách sạn xử lý.

          </p>

        </form>

        {/* THÔNG TIN LOẠI PHÒNG */}

        <aside className="h-fit rounded-xl bg-white p-6 shadow-md">

          {room.image ? (

            <img

              src={room.image}

              alt={room.name}

              className="h-44 w-full rounded-lg object-cover"

            />

          ) : (

            <div className="flex h-44 items-center justify-center rounded-lg bg-slate-100">

              <BedDouble

                size={48}

                className="text-slate-400"

              />

            </div>

          )}

          <h2 className="mt-5 text-xl font-bold">

            {room.name}

          </h2>

          <div className="mt-5 space-y-3">

            <div className="flex justify-between">

              <span>Giá mỗi đêm</span>

              <span>{formatMoney(room.price)}</span>

            </div>

            <div className="flex justify-between">

              <span>Số đêm</span>

              <span>{nights}</span>

            </div>

            <div className="flex justify-between">

              <span>Số khách</span>

              <span>{guests}</span>

            </div>

          </div>

          <div className="mt-5 flex justify-between border-t pt-5 text-xl font-bold">

            <span>Tổng tiền dự kiến</span>

            <span className="text-amber-600">

              {formatMoney(estimatedTotal)}

            </span>

          </div>

          <p className="mt-3 text-xs text-gray-500">

            Tổng tiền chính thức được Backend tính

            theo đơn giá trong SQL Server.

          </p>

        </aside>

      </div>

    </main>

  );

}

export default Booking;
