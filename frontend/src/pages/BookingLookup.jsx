
import { useRef, useState } from "react";
import { Link } from "react-router-dom";

import {
  Search,
  Phone,
  Hash,
  CalendarDays,
  BedDouble,
  Users,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Clock3
} from "lucide-react";

import {
  lookupBooking,
  requestCancelBookingByLookup
} from "../services/api";

// ==========================================
// HÀM HỖ TRỢ
// ==========================================

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + "đ";
}

function formatDate(value) {
  if (!value) return "Chưa có";

  const date = String(value).slice(0, 10);
  const parts = date.split("-");

  if (parts.length !== 3) return String(value);

  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const STATUS_LABELS = {
  Pending: "Chờ xác nhận",
  Confirmed: "Đã xác nhận",
  CheckedIn: "Đã nhận phòng",
  CheckedOut: "Đã trả phòng",
  Cancelled: "Đã hủy"
};

const STATUS_COLORS = {
  Pending: "bg-yellow-100 text-yellow-800",
  Confirmed: "bg-blue-100 text-blue-800",
  CheckedIn: "bg-green-100 text-green-800",
  CheckedOut: "bg-gray-100 text-gray-700",
  Cancelled: "bg-red-100 text-red-700"
};

// ==========================================
// TRANG TRA CỨU ĐẶT PHÒNG
// ==========================================

function BookingLookup() {
  const [bookingId, setBookingId] = useState("");
  const [guestPhone, setGuestPhone] = useState("");

  const [booking, setBooking] = useState(null);

  // Lưu thông tin đã xác minh thành công.
  // Không dùng dữ liệu đang nhập dở để hủy đơn.
  const [verifiedInfo, setVerifiedInfo] = useState(null);

  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [error, setError] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [notice, setNotice] = useState("");

  const [reason, setReason] = useState("");
  const [showCancelForm, setShowCancelForm] = useState(false);

  // Ngăn kết quả tra cứu cũ hiện lại
  // sau khi khách thay đổi thông tin.
  const lookupVersion = useRef(0);

  // ========================================
  // 1. XÓA KẾT QUẢ TRA CỨU CŨ
  // ========================================

  function clearLookupResult() {
    lookupVersion.current += 1;

    setBooking(null);
    setVerifiedInfo(null);
    setError("");
    setCancelError("");
    setNotice("");
    setReason("");
    setShowCancelForm(false);
  }

  // ========================================
  // 2. TRA CỨU ĐƠN ĐẶT PHÒNG
  // ========================================

  async function handleSubmit(event) {
    event.preventDefault();

    if (loading || cancelling) return;

    setError("");
    setNotice("");
    setCancelError("");
    setBooking(null);
    setVerifiedInfo(null);
    setShowCancelForm(false);

    const id = Number(bookingId.trim());
    const phone = guestPhone.trim();

    if (!Number.isSafeInteger(id) || id <= 0) {
      setError("Vui lòng nhập mã đặt phòng hợp lệ.");
      return;
    }

    if (!/^0[0-9]{9}$/.test(phone)) {
      setError(
        "Số điện thoại phải có 10 chữ số và bắt đầu bằng 0."
      );
      return;
    }

    const version = ++lookupVersion.current;

    setLoading(true);

    try {
      const result = await lookupBooking(id, phone);

      // Bỏ qua phản hồi lỗi thời
      if (lookupVersion.current !== version) return;

      if (!result?.booking) {
        throw new Error(
          "Không tìm thấy dữ liệu đơn đặt phòng."
        );
      }

      setBooking(result.booking);

      // Chỉ lưu sau khi Backend xác minh thành công
      setVerifiedInfo({
        bookingId: id,
        guestPhone: phone
      });
    } catch (err) {
      if (lookupVersion.current !== version) return;

      setError(
        err.status === 429
          ? "Bạn đã tra cứu quá nhiều lần. Vui lòng chờ khoảng 1 phút."
          : err.message || "Không thể tra cứu đặt phòng."
      );
    } finally {
      if (lookupVersion.current === version) {
        setLoading(false);
      }
    }
  }

  // ========================================
  // 3. YÊU CẦU HỦY ĐẶT PHÒNG
  // ========================================

  async function handleCancelRequest() {
    if (
      !booking ||
      !verifiedInfo ||
      cancelling ||
      loading
    ) {
      return;
    }

    if (
      booking.status !== "Pending" &&
      booking.status !== "Confirmed"
    ) {
      setCancelError(
        "Trạng thái hiện tại không cho phép yêu cầu hủy."
      );
      return;
    }

    if (booking.cancellationRequestPending) {
      setCancelError(
        "Đơn đã có yêu cầu hủy đang chờ xử lý."
      );
      return;
    }

    const cancelReason = reason.trim();

    if (cancelReason.length > 500) {
      setCancelError(
        "Lý do hủy không được vượt quá 500 ký tự."
      );
      return;
    }

    const confirmationMessage =
      booking.status === "Pending"
        ? `Bạn có chắc chắn muốn hủy đơn #${booking.id}? Đơn sẽ chuyển sang trạng thái Đã hủy.`
        : `Bạn muốn gửi yêu cầu hủy đơn #${booking.id} cho khách sạn xem xét?`;

    if (!window.confirm(confirmationMessage)) {
      return;
    }

    setCancelling(true);
    setCancelError("");
    setNotice("");

    const version = lookupVersion.current;

    try {
      const result = await requestCancelBookingByLookup(
        verifiedInfo.bookingId,
        verifiedInfo.guestPhone,
        cancelReason
      );

      if (lookupVersion.current !== version) return;

      if (result.status === "Cancelled") {
        // Pending: Backend đã hủy ngay
        setBooking((previous) =>
          previous
            ? {
                ...previous,
                status: "Cancelled",
                cancellationRequestPending: false
              }
            : null
        );

        setNotice(
          result.message || "Đã hủy đặt phòng thành công."
        );
      } else if (result.cancellationRequestPending) {
        // Confirmed: Chờ Admin/Staff xem xét
        setBooking((previous) =>
          previous
            ? {
                ...previous,
                cancellationRequestPending: true
              }
            : null
        );

        setNotice(
          result.message ||
            "Đã gửi yêu cầu hủy. Vui lòng chờ khách sạn xem xét."
        );
      }

      setShowCancelForm(false);
      setReason("");
    } catch (err) {
      if (lookupVersion.current !== version) return;

      setCancelError(
        err.status === 429
          ? "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau khoảng 1 phút."
          : err.message ||
              "Không thể gửi yêu cầu hủy đặt phòng."
      );

      if (err.status === 409) {
        setCancelError(
          "Trạng thái đơn có thể đã thay đổi. " +
            "Vui lòng nhấn Tra cứu đặt phòng để cập nhật."
        );
      }
    } finally {
      setCancelling(false);
    }
  }

  const canRequestCancel =
    booking &&
    (booking.status === "Pending" ||
      booking.status === "Confirmed") &&
    !booking.cancellationRequestPending;

  // ========================================
  // 4. GIAO DIỆN
  // ========================================

  return (
    <main className="min-h-[70vh] bg-gray-50 px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 text-center">
          <Search
            size={44}
            className="mx-auto text-amber-500"
          />

          <h1 className="mt-4 text-3xl font-bold text-slate-900">
            Tra cứu đặt phòng
          </h1>

          <p className="mt-3 text-gray-600">
            Nhập mã đơn và số điện thoại đã sử dụng
            khi đặt phòng. Không cần đăng nhập.
          </p>
        </div>

        {/* FORM TRA CỨU */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white p-7 shadow-md"
        >
          <div className="grid gap-5 md:grid-cols-2">
            <label className="block">
              <span className="font-medium">
                Mã đơn đặt phòng *
              </span>

              <div className="relative mt-2">
                <Hash
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={bookingId}
                  disabled={cancelling}
                  onChange={(event) => {
                    setBookingId(
                      event.target.value.replace(/\D/g, "")
                    );
                    clearLookupResult();
                  }}
                  placeholder="Ví dụ: 7"
                  className="w-full rounded-lg border p-3 pl-10 outline-none focus:border-amber-500"
                />
              </div>
            </label>

            <label className="block">
              <span className="font-medium">
                Số điện thoại đã đăng ký *
              </span>

              <div className="relative mt-2">
                <Phone
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  required
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={guestPhone}
                  disabled={cancelling}
                  onChange={(event) => {
                    setGuestPhone(
                      event.target.value.replace(/\D/g, "")
                    );
                    clearLookupResult();
                  }}
                  placeholder="0912345678"
                  className="w-full rounded-lg border p-3 pl-10 outline-none focus:border-amber-500"
                />
              </div>
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-lg bg-red-50 p-4 text-red-700"
            >
              <AlertCircle size={20} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || cancelling}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 p-4 font-bold text-slate-900 hover:bg-amber-400 disabled:opacity-50"
          >
            <Search size={20} />
            {loading
              ? "Đang tra cứu..."
              : "Tra cứu đặt phòng"}
          </button>

          <p className="mt-4 text-center text-sm text-gray-500">
            Chỉ hiển thị thông tin khi mã đơn và
            số điện thoại cùng khớp.
          </p>
        </form>

        {/* KẾT QUẢ TRA CỨU */}
        {booking && (
          <section className="mt-8 rounded-2xl bg-white p-7 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-gray-500">
                  Kết quả tra cứu
                </p>

                <h2 className="text-2xl font-bold">
                  Đơn đặt phòng #{booking.id}
                </h2>
              </div>

              <span
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  STATUS_COLORS[booking.status] ||
                  "bg-gray-100 text-gray-700"
                }`}
              >
                {STATUS_LABELS[booking.status] ||
                  booking.status}
              </span>
            </div>

            <div className="mt-6 grid gap-5 border-t pt-6 md:grid-cols-2">
              <div>
                <p className="text-sm text-gray-500">
                  Người đặt phòng
                </p>
                <p className="mt-1 font-semibold">
                  {booking.guestFullName || "Chưa cập nhật"}
                </p>
              </div>

              <div>
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <BedDouble size={16} />
                  Loại phòng
                </p>
                <p className="mt-1 font-semibold">
                  {booking.roomTypeName}
                </p>
              </div>

              <div>
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <CalendarDays size={16} />
                  Ngày nhận phòng
                </p>
                <p className="mt-1 font-semibold">
                  {formatDate(booking.checkIn)}
                </p>
              </div>

              <div>
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <CalendarDays size={16} />
                  Ngày trả phòng
                </p>
                <p className="mt-1 font-semibold">
                  {formatDate(booking.checkOut)}
                </p>
              </div>

              <div>
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <Users size={16} />
                  Số khách
                </p>
                <p className="mt-1 font-semibold">
                  {booking.guests} khách
                </p>
              </div>

              <div>
                <p className="text-sm text-gray-500">
                  Phòng được phân
                </p>
                <p className="mt-1 font-semibold">
                  {booking.roomNumber
                    ? `Phòng ${booking.roomNumber}`
                    : "Chưa phân phòng"}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t pt-6">
              <span className="font-semibold">
                Tổng tiền
              </span>

              <span className="text-2xl font-bold text-amber-600">
                {formatMoney(booking.totalAmount)}
              </span>
            </div>

            {/* THÔNG BÁO THÀNH CÔNG */}
            {notice && (
              <div
                role="status"
                className="mt-6 flex items-start gap-2 rounded-lg bg-green-50 p-4 text-green-800"
              >
                <CheckCircle2
                  size={20}
                  className="shrink-0"
                />
                <span>{notice}</span>
              </div>
            )}

            {/* YÊU CẦU HỦY ĐANG CHỜ DUYỆT */}
            {booking.cancellationRequestPending && (
              <div className="mt-6 flex items-start gap-3 rounded-lg bg-amber-50 p-4 text-amber-800">
                <Clock3 size={22} className="shrink-0" />

                <div>
                  <p className="font-semibold">
                    Đang chờ xử lý yêu cầu hủy
                  </p>
                  <p className="mt-1 text-sm">
                    Khách sạn đã nhận được yêu cầu hủy
                    của bạn. Đơn vẫn ở trạng thái
                    Đã xác nhận cho đến khi nhân viên
                    xử lý.
                  </p>
                </div>
              </div>
            )}

            {/* FORM YÊU CẦU HỦY */}
            {canRequestCancel && (
              <div className="mt-7 border-t pt-6">
                {!showCancelForm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCancelForm(true);
                      setCancelError("");
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-red-500 p-3 font-semibold text-red-700 hover:bg-red-50"
                  >
                    <XCircle size={20} />
                    Yêu cầu hủy đặt phòng
                  </button>
                ) : (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-5">
                    <h3 className="flex items-center gap-2 text-lg font-bold text-red-800">
                      <XCircle size={21} />
                      Yêu cầu hủy đơn #{booking.id}
                    </h3>

                    <p className="mt-3 text-sm text-red-800">
                      {booking.status === "Pending"
                        ? "Đơn đang chờ xác nhận sẽ được hủy ngay sau khi bạn đồng ý."
                        : "Đơn đã xác nhận. Khách sạn sẽ xem xét yêu cầu hủy trước khi thay đổi trạng thái đơn."}
                    </p>

                    <label className="mt-5 block">
                      <span className="font-medium">
                        Lý do hủy (không bắt buộc)
                      </span>

                      <textarea
                        rows={3}
                        maxLength={500}
                        value={reason}
                        disabled={cancelling}
                        onChange={(event) =>
                          setReason(event.target.value)
                        }
                        placeholder="Ví dụ: Tôi muốn thay đổi lịch trình..."
                        className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-3 outline-none focus:border-red-400"
                      />

                      <p className="mt-1 text-right text-xs text-gray-500">
                        {reason.length}/500 ký tự
                      </p>
                    </label>

                    {cancelError && (
                      <p
                        role="alert"
                        className="mt-4 rounded-lg bg-white p-3 text-sm text-red-700"
                      >
                        {cancelError}
                      </p>
                    )}

                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={handleCancelRequest}
                        disabled={cancelling}
                        className="rounded-lg bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        {cancelling
                          ? "Đang xử lý..."
                          : "Xác nhận yêu cầu hủy"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowCancelForm(false);
                          setCancelError("");
                          setReason("");
                        }}
                        disabled={cancelling}
                        className="rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold hover:bg-gray-50 disabled:opacity-50"
                      >
                        Quay lại
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TRẠNG THÁI KHÔNG THỂ HỦY */}
            {["CheckedIn", "CheckedOut", "Cancelled"].includes(
              booking.status
            ) && (
              <p className="mt-6 rounded-lg bg-gray-100 p-4 text-center text-sm text-gray-600">
                Đơn ở trạng thái này không thể
                yêu cầu hủy trực tuyến.
              </p>
            )}
          </section>
        )}

        <div className="mt-8 text-center">
          <Link
            to="/rooms"
            className="font-semibold text-amber-700 hover:underline"
          >
            ← Quay lại danh sách phòng
          </Link>
        </div>
      </div>
    </main>
  );
}

export default BookingLookup;
