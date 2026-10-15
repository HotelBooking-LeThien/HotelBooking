
import {
  useCallback,
  useEffect,
  useState
} from "react";

import {
  Link,
  useLocation
} from "react-router-dom";

import {
  CalendarDays,
  BedDouble,
  RefreshCw,
  Users,
  Clock3,
  CheckCircle2,
  XCircle,
  DoorOpen,
  LogOut,
  ClipboardList,
  AlertTriangle
} from "lucide-react";

import {
  getAuthToken,
  getMySqlBookings,
  cancelMySqlBooking
} from "../services/api";

// ==========================================
// TRẠNG THÁI ĐƠN TỪ SQL SERVER
// ==========================================

const bookingStatuses = {
  Pending: {
    label: "Chờ xác nhận",
    className: "bg-yellow-100 text-yellow-800",
    Icon: Clock3
  },

  Confirmed: {
    label: "Đã xác nhận",
    className: "bg-blue-100 text-blue-800",
    Icon: CheckCircle2
  },

  CheckedIn: {
    label: "Đã nhận phòng",
    className: "bg-green-100 text-green-800",
    Icon: DoorOpen
  },

  CheckedOut: {
    label: "Đã trả phòng",
    className: "bg-slate-100 text-slate-700",
    Icon: LogOut
  },

  Cancelled: {
    label: "Đã hủy",
    className: "bg-red-100 text-red-700",
    Icon: XCircle
  }
};

// ==========================================
// HÀM ĐỊNH DẠNG
// ==========================================

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + "đ";
}

function formatDate(value) {
  if (!value) return "—";

  const [year, month, day] = String(value)
    .slice(0, 10)
    .split("-");

  return `${day}/${month}/${year}`;
}

function calculateNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;

  const start = Date.parse(
    `${String(checkIn).slice(0, 10)}T00:00:00Z`
  );

  const end = Date.parse(
    `${String(checkOut).slice(0, 10)}T00:00:00Z`
  );

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return 0;
  }

  return Math.max(
    0,
    Math.round((end - start) / 86400000)
  );
}

// ==========================================
// TRANG ĐƠN ĐẶT PHÒNG CỦA CUSTOMER
// ==========================================

function MyBookings() {
  const location = useLocation();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState(
    location.state?.bookingCreated
      ? "Gửi yêu cầu đặt phòng thành công! Đơn của bạn đang chờ khách sạn xác nhận."
      : ""
  );

  // ID đơn đang được gửi yêu cầu hủy
  const [cancellingId, setCancellingId] = useState(null);

  // ID đơn khách đã nhấn Hủy và cần xác nhận
  const [confirmCancelId, setConfirmCancelId] = useState(null);

  // ========================================
  // 1. LẤY DANH SÁCH ĐƠN TỪ SQL SERVER
  // ========================================

  const loadBookings = useCallback(
    async (showLoading = true) => {
      const token = getAuthToken();

      if (!token) {
        setError(
          "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại."
        );

        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (showLoading) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      try {
        const data = await getMySqlBookings(token);

        setBookings(
          Array.isArray(data) ? data : []
        );
      } catch (err) {
        setError(
          err.message ||
            "Không thể tải lịch sử đặt phòng."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  // ========================================
  // 2. MỞ XÁC NHẬN HỦY
  // ========================================

  function handleOpenCancel(booking) {
    if (booking.status !== "Pending") {
      setError(
        "Chỉ có thể hủy đơn đang chờ xác nhận."
      );
      return;
    }

    setError("");
    setSuccess("");
    setConfirmCancelId(booking.id);
  }

  // ========================================
  // 3. GỬI YÊU CẦU HỦY ĐƠN
  // ========================================

  async function handleConfirmCancel(bookingId) {
    if (cancellingId !== null) return;

    const booking = bookings.find(
      item => item.id === bookingId
    );

    if (!booking || booking.status !== "Pending") {
      setConfirmCancelId(null);
      setError(
        "Đơn này không còn ở trạng thái chờ xác nhận."
      );
      return;
    }

    const token = getAuthToken();

    if (!token) {
      setConfirmCancelId(null);
      setError(
        "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
      );
      return;
    }

    setCancellingId(bookingId);
    setError("");
    setSuccess("");

    try {
      const result = await cancelMySqlBooking(
        bookingId,
        token
      );

      // Cập nhật ngay giao diện sau khi API báo thành công
      setBookings(currentBookings =>
        currentBookings.map(item =>
          item.id === bookingId
            ? {
                ...item,
                status: "Cancelled"
              }
            : item
        )
      );

      setConfirmCancelId(null);

      setSuccess(
        result?.message ||
          `Đã hủy thành công đơn #${bookingId}.`
      );

      // Đồng bộ lại dữ liệu mới nhất từ SQL Server
      // Lỗi tải lại sẽ không làm mất kết quả hủy đã thành công.
      try {
        const latestData = await getMySqlBookings(token);

        if (Array.isArray(latestData)) {
          setBookings(latestData);
        }
      } catch {
        // Giữ lại trạng thái Cancelled đã được API xác nhận.
      }

    } catch (err) {
      setConfirmCancelId(null);

      setError(
        err.message ||
          "Không thể hủy đơn đặt phòng. Vui lòng thử lại."
      );

      // Nếu Admin vừa xác nhận đơn, tải lại trạng thái mới.
      try {
        const latestData = await getMySqlBookings(token);

        if (Array.isArray(latestData)) {
          setBookings(latestData);
        }
      } catch {
        // Giữ lỗi hủy hiện tại.
      }

    } finally {
      setCancellingId(null);
    }
  }

  // ========================================
  // 4. GIAO DIỆN
  // ========================================

  return (
    <main className="mx-auto min-h-[70vh] max-w-6xl px-6 py-14">

      {/* TIÊU ĐỀ */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            Đơn đặt phòng của tôi
          </h1>

          <p className="mt-2 text-gray-500">
            Theo dõi đơn đặt phòng và lịch lưu trú của bạn
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSuccess("");
            loadBookings(false);
          }}
          disabled={
            loading ||
            refreshing ||
            cancellingId !== null
          }
          className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={refreshing ? "animate-spin" : ""}
          />

          Làm mới
        </button>
      </div>

      {/* THÔNG BÁO THÀNH CÔNG */}
      {success && (
        <div
          role="status"
          className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-green-700"
        >
          <CheckCircle2
            size={19}
            className="mr-2 inline"
          />

          {success}
        </div>
      )}

      {/* THÔNG BÁO LỖI */}
      {error && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700"
        >
          <AlertTriangle
            size={19}
            className="mr-2 inline"
          />

          {error}
        </div>
      )}

      {/* LOADING */}
      {loading ? (
        <div className="rounded-xl bg-white p-12 text-center shadow-sm">
          <RefreshCw
            size={32}
            className="mx-auto mb-4 animate-spin text-amber-600"
          />

          <p className="text-gray-500">
            Đang tải danh sách đặt phòng từ SQL Server...
          </p>
        </div>

      ) : bookings.length === 0 && !error ? (

        /* CHƯA CÓ ĐƠN */
        <div className="rounded-xl bg-white p-12 text-center shadow-sm">
          <ClipboardList
            size={44}
            className="mx-auto mb-4 text-slate-400"
          />

          <h2 className="text-xl font-bold text-slate-900">
            Bạn chưa có đơn đặt phòng nào
          </h2>

          <p className="mt-3 text-gray-500">
            Hãy khám phá các loại phòng của khách sạn.
          </p>

          <Link
            to="/rooms"
            className="mt-6 inline-block rounded-lg bg-amber-500 px-6 py-3 font-semibold text-slate-900 hover:bg-amber-400"
          >
            Khám phá phòng nghỉ
          </Link>
        </div>

      ) : (

        /* DANH SÁCH ĐƠN */
        <div className="space-y-6">

          {bookings.map(booking => {
            const status =
              bookingStatuses[booking.status] || {
                label: booking.status,
                className: "bg-gray-100 text-gray-700",
                Icon: Clock3
              };

            const StatusIcon = status.Icon;

            const nights = calculateNights(
              booking.checkIn,
              booking.checkOut
            );

            const isPending =
              booking.status === "Pending";

            const isCancelling =
              cancellingId === booking.id;

            const isConfirming =
              confirmCancelId === booking.id;

            return (
              <article
                key={booking.id}
                className="rounded-xl bg-white p-6 shadow-md"
              >

                {/* ĐẦU THẺ */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">

                  <div>
                    <p className="text-sm text-gray-500">
                      Mã đơn #{booking.id}
                    </p>

                    <h2 className="mt-2 flex items-center gap-2 text-xl font-bold text-slate-900">
                      <BedDouble
                        size={22}
                        className="text-amber-600"
                      />

                      {booking.roomTypeName}
                    </h2>

                    <p className="mt-2 text-sm text-gray-500">
                      {booking.roomNumber
                        ? `Số phòng: ${booking.roomNumber}`
                        : "Chưa phân phòng vật lý"}
                    </p>
                  </div>

                  {/* TRẠNG THÁI */}
                  <span
                    className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${status.className}`}
                  >
                    <StatusIcon size={17} />
                    {status.label}
                  </span>
                </div>

                {/* THÔNG TIN ĐƠN */}
                <div className="mt-5 grid gap-5 md:grid-cols-3">

                  {/* NGÀY NHẬN */}
                  <div className="flex items-start gap-3">
                    <CalendarDays
                      size={20}
                      className="mt-1 text-amber-600"
                    />

                    <div>
                      <p className="text-sm text-gray-500">
                        Ngày nhận phòng
                      </p>

                      <p className="font-semibold">
                        {formatDate(booking.checkIn)}
                      </p>
                    </div>
                  </div>

                  {/* NGÀY TRẢ */}
                  <div className="flex items-start gap-3">
                    <CalendarDays
                      size={20}
                      className="mt-1 text-amber-600"
                    />

                    <div>
                      <p className="text-sm text-gray-500">
                        Ngày trả phòng
                      </p>

                      <p className="font-semibold">
                        {formatDate(booking.checkOut)}
                      </p>
                    </div>
                  </div>

                  {/* SỐ KHÁCH */}
                  <div className="flex items-start gap-3">
                    <Users
                      size={20}
                      className="mt-1 text-amber-600"
                    />

                    <div>
                      <p className="text-sm text-gray-500">
                        Số lượng khách
                      </p>

                      <p className="font-semibold">
                        {booking.guests} khách
                      </p>
                    </div>
                  </div>
                </div>

                {/* SỐ ĐÊM VÀ TỔNG TIỀN */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-5">

                  <div>
                    <p className="text-sm text-gray-500">
                      Thời gian lưu trú
                    </p>

                    <p className="font-medium">
                      {nights} đêm
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-sm text-gray-500">
                      Tổng tiền
                    </p>

                    <p className="text-2xl font-bold text-amber-600">
                      {formatMoney(booking.totalAmount)}
                    </p>
                  </div>
                </div>

                {/* THÔNG BÁO THEO TRẠNG THÁI */}
                {isPending && (
                  <p className="mt-5 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
                    Đơn của bạn đã được gửi đến khách sạn
                    và đang chờ Admin hoặc nhân viên xác nhận.
                  </p>
                )}

                {booking.status === "Confirmed" && (
                  <p className="mt-5 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
                    Khách sạn đã xác nhận đơn đặt phòng của bạn.
                  </p>
                )}

                {booking.status === "CheckedIn" && (
                  <p className="mt-5 rounded-lg bg-green-50 p-3 text-sm text-green-800">
                    Bạn đã nhận phòng và đang trong thời gian lưu trú.
                  </p>
                )}

                {booking.status === "CheckedOut" && (
                  <p className="mt-5 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                    Đơn đặt phòng đã hoàn thành.
                    Cảm ơn bạn đã sử dụng HotelBooking!
                  </p>
                )}

                {booking.status === "Cancelled" && (
                  <p className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    Đơn đặt phòng này đã được hủy.
                  </p>
                )}

                {/* ================================= */}
                {/* NÚT HỦY CHỈ DÀNH CHO PENDING */}
                {/* ================================= */}

                {isPending && (
                  <div className="mt-5 border-t pt-5">

                    {!isConfirming ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenCancel(booking)
                        }
                        disabled={
                          cancellingId !== null ||
                          refreshing
                        }
                        className="flex items-center gap-2 rounded-lg border border-red-300 px-5 py-3 font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <XCircle size={19} />
                        Hủy đặt phòng
                      </button>
                    ) : (

                      /* HỘP XÁC NHẬN HỦY */
                      <div className="rounded-xl border border-red-200 bg-red-50 p-5">

                        <div className="flex items-start gap-3">
                          <AlertTriangle
                            size={24}
                            className="shrink-0 text-red-600"
                          />

                          <div>
                            <h3 className="font-bold text-red-800">
                              Xác nhận hủy đơn #{booking.id}
                            </h3>

                            <p className="mt-2 text-sm text-red-700">
                              Bạn có chắc chắn muốn hủy đơn
                              đặt phòng này không?
                            </p>

                            <p className="mt-2 text-sm text-red-700">
                              Sau khi hủy, đơn sẽ chuyển sang
                              trạng thái Đã hủy và không thể
                              tiếp tục xác nhận.
                            </p>
                          </div>
                        </div>

                        <div className="mt-5 flex flex-wrap gap-3">

                          <button
                            type="button"
                            onClick={() =>
                              handleConfirmCancel(booking.id)
                            }
                            disabled={isCancelling}
                            className="rounded-lg bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {isCancelling
                              ? "Đang hủy..."
                              : "Xác nhận hủy"}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setConfirmCancelId(null)
                            }
                            disabled={isCancelling}
                            className="rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold text-slate-700 hover:bg-gray-50 disabled:opacity-50"
                          >
                            Giữ đơn đặt phòng
                          </button>

                        </div>
                      </div>
                    )}
                  </div>
                )}

              </article>
            );
          })}

        </div>
      )}
    </main>
  );
}

export default MyBookings;
