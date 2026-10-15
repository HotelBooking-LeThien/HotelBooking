
import {
  useCallback,
  useEffect,
  useState
} from "react";

import {
  CalendarCheck,
  RefreshCw,
  CheckCircle2,
  LogIn,
  LogOut,
  XCircle,
  BedDouble,
  Phone,
  Mail,
  Clock3,
  CreditCard,
  Banknote,
  ReceiptText,
  Wallet,
  AlertCircle,
  X,
  ChevronDown
} from "lucide-react";

import {
  getAuthToken,
  getAdminBookings,
  confirmAdminBooking,
  checkInAdminBooking,
  checkOutAdminBooking,
  cancelAdminBooking,
  approveAdminCancellation,
  rejectAdminCancellation,
  collectAtHotelPayment
} from "../services/api";

// ==========================================
// 1. CẤU HÌNH TRẠNG THÁI
// ==========================================

const statusLabels = {
  Pending: "Chờ xác nhận",
  Confirmed: "Đã xác nhận",
  CheckedIn: "Đã nhận phòng",
  CheckedOut: "Đã trả phòng",
  Cancelled: "Đã hủy"
};

const statusStyles = {
  Pending: "bg-yellow-100 text-yellow-800",
  Confirmed: "bg-blue-100 text-blue-800",
  CheckedIn: "bg-emerald-100 text-emerald-800",
  CheckedOut: "bg-slate-100 text-slate-700",
  Cancelled: "bg-red-100 text-red-700"
};

const bookingFilters = [
  ["all", "Tất cả"],
  ["Pending", "Chờ xác nhận"],
  ["Confirmed", "Đã xác nhận"],
  ["CheckedIn", "Đã nhận phòng"],
  ["CheckedOut", "Đã trả phòng"],
  ["Cancelled", "Đã hủy"],
  ["cancellation_pending", "Chờ duyệt hủy"]
];

const paymentFilters = [
  ["all", "Tất cả thanh toán"],
  ["Paid", "Đã thanh toán"],
  ["Pending", "Chờ thanh toán"],
  ["Unpaid", "Chưa thu tiền"],
  ["NeedsReview", "Cần đối soát"]
];

// ==========================================
// 2. HÀM HỖ TRỢ
// ==========================================

function formatMoney(value) {
  const number = Number(value ?? 0);

  if (!Number.isFinite(number)) return "—";

  return number.toLocaleString("vi-VN") + "đ";
}

function formatDate(value) {
  if (!value) return "—";

  const parts = String(value)
    .slice(0, 10)
    .split("-");

  if (parts.length !== 3) {
    return String(value);
  }

  const [year, month, day] = parts;

  return `${day}/${month}/${year}`;
}

function formatDateTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getPaymentMethodLabel(method) {
  switch (method) {
    case "PayOS":
      return "payOS trực tuyến";

    case "AtHotel":
      return "Tại khách sạn";

    default:
      return "Chưa xác định";
  }
}

function getPaymentStatusLabel(status) {
  switch (status) {
    case "Paid":
      return "Đã thanh toán";

    case "Pending":
      return "Chờ thanh toán";

    case "Unpaid":
      return "Chưa thu tiền";

    case "NeedsReview":
      return "Cần đối soát";

    case "Cancelled":
    case "Canceled":
      return "Giao dịch đã hủy";

    case "Expired":
      return "Giao dịch hết hạn";

    case "Failed":
      return "Thanh toán thất bại";

    default:
      return status || "Chưa ghi nhận";
  }
}

function getPaymentStatusStyle(status) {
  switch (status) {
    case "Paid":
      return "bg-emerald-100 text-emerald-800";

    case "Pending":
      return "bg-amber-100 text-amber-800";

    case "NeedsReview":
    case "Failed":
      return "bg-red-100 text-red-800";

    case "Cancelled":
    case "Canceled":
    case "Expired":
      return "bg-orange-100 text-orange-800";

    default:
      return "bg-slate-100 text-slate-700";
  }
}

// ==========================================
// 3. KIỂM TRA ĐƠN CÓ THỂ THU TIỀN
// ==========================================

function canCollectAtHotel(booking) {
  const validStatuses = [
    "Pending",
    "Confirmed",
    "CheckedIn"
  ];

  return (
    booking.paymentMethod === "AtHotel" &&
    (booking.paymentStatus || "Unpaid") === "Unpaid" &&
    validStatuses.includes(booking.status) &&
    !booking.cancellationRequestPending &&
    booking.cancellationReviewStatus !== "Pending"
  );
}

// ==========================================
// 4. HIỂN THỊ PHƯƠNG THỨC THANH TOÁN
// ==========================================

function PaymentMethodCell({ booking }) {
  const method = booking.paymentMethod;

  return (
    <div className="min-w-[150px]">
      <div className="flex items-center gap-2">
        {method === "PayOS" ? (
          <CreditCard
            size={18}
            className="text-blue-600"
          />
        ) : method === "AtHotel" ? (
          <Banknote
            size={18}
            className="text-amber-600"
          />
        ) : (
          <AlertCircle
            size={18}
            className="text-gray-400"
          />
        )}

        <span className="font-medium text-slate-800">
          {getPaymentMethodLabel(method)}
        </span>
      </div>

      {method === "PayOS" && (
        <p className="mt-2 text-xs text-gray-500">
          Chuyển khoản trực tuyến
        </p>
      )}

      {method === "AtHotel" && (
        <p className="mt-2 text-xs text-gray-500">
          Thu tại quầy lễ tân
        </p>
      )}

      {!method && (
        <p className="mt-2 text-xs text-gray-400">
          Có thể là đơn cũ
        </p>
      )}
    </div>
  );
}

// ==========================================
// 5. HIỂN THỊ TRẠNG THÁI THANH TOÁN
// ==========================================

function PaymentStatusCell({ booking }) {
  const paymentStatus =
    booking.paymentStatus || "Unpaid";

  const isPaid = paymentStatus === "Paid";

  const paidAmount = Number(
    booking.paidAmount ?? 0
  );

  return (
    <div className="min-w-[185px] space-y-2">
      <span
        className={
          "inline-flex items-center gap-1 rounded-full " +
          "px-3 py-1 text-xs font-semibold " +
          getPaymentStatusStyle(paymentStatus)
        }
      >
        {isPaid ? (
          <CheckCircle2 size={14} />
        ) : paymentStatus === "NeedsReview" ? (
          <AlertCircle size={14} />
        ) : (
          <Clock3 size={14} />
        )}

        {getPaymentStatusLabel(paymentStatus)}
      </span>

      {isPaid && (
        <>
          <p className="text-sm font-semibold text-emerald-700">
            Đã nhận: {formatMoney(paidAmount)}
          </p>

          {booking.paidAt && (
            <p className="text-xs text-gray-500">
              Thời gian:{" "}
              {formatDateTime(booking.paidAt)}
            </p>
          )}

          {booking.payOSOrderCode != null && (
            <p className="break-all text-xs text-gray-500">
              Mã payOS:{" "}
              {String(booking.payOSOrderCode)}
            </p>
          )}

          {booking.providerReference && (
            <p className="break-all text-xs text-gray-500">
              Mã tham chiếu:{" "}
              {booking.providerReference}
            </p>
          )}
        </>
      )}

      {!isPaid && paymentStatus === "Pending" && (
        <p className="text-xs text-amber-700">
          Hệ thống chưa xác nhận đã nhận tiền.
        </p>
      )}

      {!isPaid &&
        booking.paymentMethod === "AtHotel" &&
        paymentStatus === "Unpaid" && (
          <p className="text-xs text-gray-500">
            Chưa ghi nhận thu tiền tại khách sạn.
          </p>
        )}

      {!isPaid &&
        booking.paymentMethod === "PayOS" &&
        paymentStatus === "Unpaid" && (
          <p className="text-xs text-gray-500">
            Chưa có giao dịch thanh toán thành công.
          </p>
        )}
    </div>
  );
}

// ==========================================
// 6. HỘP THOẠI XÁC NHẬN THU TIỀN
// ==========================================

function CollectPaymentModal({
  booking,
  note,
  setNote,
  busy,
  onClose,
  onConfirm
}) {
  if (!booking) return null;

  return (
    <div
      className={
        "fixed inset-0 z-50 flex items-center " +
        "justify-center bg-slate-950/60 p-4"
      }
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="collect-payment-title"
        className={
          "w-full max-w-lg rounded-2xl " +
          "bg-white p-6 shadow-2xl"
        }
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="collect-payment-title"
              className="text-xl font-bold text-slate-900"
            >
              Xác nhận đã thu tiền
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Thu tiền tại quầy lễ tân
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng"
            className={
              "rounded-lg p-2 text-gray-500 " +
              "hover:bg-slate-100 disabled:opacity-50"
            }
          >
            <X size={20} />
          </button>
        </div>

        <div className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4">
          <div className="flex justify-between gap-3">
            <span className="text-gray-500">
              Mã đơn
            </span>

            <strong>#{booking.id}</strong>
          </div>

          <div className="flex justify-between gap-3">
            <span className="text-gray-500">
              Khách hàng
            </span>

            <strong className="text-right">
              {booking.guestFullName ||
                booking.customerName ||
                "Khách vãng lai"}
            </strong>
          </div>

          <div className="flex justify-between gap-3">
            <span className="text-gray-500">
              Hình thức
            </span>

            <strong>Tại khách sạn</strong>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <p className="text-sm text-gray-600">
              Tổng số tiền cần thu
            </p>

            <p className="mt-1 text-3xl font-bold text-emerald-700">
              {formatMoney(booking.totalAmount)}
            </p>
          </div>
        </div>

        <label
          htmlFor="collection-note"
          className="mt-5 block text-sm font-semibold text-slate-800"
        >
          Ghi chú thu tiền
        </label>

        <textarea
          id="collection-note"
          rows={3}
          maxLength={500}
          value={note}
          disabled={busy}
          onChange={event =>
            setNote(event.target.value)
          }
          placeholder={
            "Ví dụ: Đã nhận tiền mặt tại lễ tân " +
            "hoặc khách chuyển khoản trực tiếp."
          }
          className={
            "mt-2 w-full resize-none rounded-lg border " +
            "border-slate-200 p-3 outline-none " +
            "focus:border-emerald-500"
          }
        />

        <p className="mt-1 text-right text-xs text-gray-400">
          {note.length}/500
        </p>

        <div
          className={
            "mt-4 rounded-lg border border-amber-200 " +
            "bg-amber-50 p-3 text-sm text-amber-900"
          }
        >
          <strong>Lưu ý:</strong> Chỉ xác nhận khi
          khách sạn đã thực sự nhận đủ số tiền.
          Thao tác sẽ ghi nhận giao dịch Paid
          trong SQL Server.
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={
              "rounded-lg border border-slate-200 " +
              "px-4 py-3 font-medium text-slate-700 " +
              "hover:bg-slate-50 disabled:opacity-50"
            }
          >
            Quay lại
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={
              "flex items-center gap-2 rounded-lg " +
              "bg-emerald-600 px-4 py-3 font-semibold " +
              "text-white hover:bg-emerald-700 " +
              "disabled:cursor-not-allowed " +
              "disabled:opacity-50"
            }
          >
            {busy ? (
              <RefreshCw
                size={18}
                className="animate-spin"
              />
            ) : (
              <CheckCircle2 size={18} />
            )}

            {busy
              ? "Đang xác nhận..."
              : "Đã nhận đủ tiền"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 7. TRANG QUẢN LÝ ĐẶT PHÒNG
// ==========================================

function AdminBookings() {
  const [bookings, setBookings] = useState([]);

  const [filter, setFilter] = useState("all");

  const [paymentFilter, setPaymentFilter] =
    useState("all");

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] =
    useState(false);

  const [processingId, setProcessingId] =
    useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Trạng thái hộp thoại thu tiền
  const [collectBooking, setCollectBooking] =
    useState(null);

  const [collectionNote, setCollectionNote] =
    useState("");

  // ========================================
  // 8. TẢI DANH SÁCH
  // ========================================

  const loadBookings = useCallback(
    async (showLoading = true) => {
      const token = getAuthToken();

      if (!token) {
        setError(
          "Phiên đăng nhập đã hết hạn. " +
          "Vui lòng đăng nhập lại."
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
        const data = await getAdminBookings(token);

        setBookings(
          Array.isArray(data) ? data : []
        );
      } catch (err) {
        setError(
          err.message ||
          "Không thể tải danh sách đặt phòng."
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
  // 9. THAO TÁC QUẢN LÝ ĐẶT PHÒNG
  // ========================================

  async function handleAction(booking, action) {
    if (processingId !== null) return;

    const actionLabels = {
      confirm: "xác nhận",
      checkin: "nhận phòng",
      checkout: "trả phòng",
      cancel: "hủy",
      approveCancellation:
        "chấp nhận yêu cầu hủy",
      rejectCancellation:
        "từ chối yêu cầu hủy"
    };

    const actionText = actionLabels[action];

    if (!actionText) return;

    const accepted = window.confirm(
      `Bạn có chắc muốn ${actionText} đơn #${booking.id}?`
    );

    if (!accepted) return;

    const token = getAuthToken();

    if (!token) {
      setError("Bạn cần đăng nhập lại.");
      return;
    }

    setProcessingId(booking.id);
    setError("");
    setSuccess("");

    try {
      let result;

      switch (action) {
        case "confirm":
          result = await confirmAdminBooking(
            booking.id,
            token
          );
          break;

        case "checkin":
          result = await checkInAdminBooking(
            booking.id,
            token
          );
          break;

        case "checkout":
          result = await checkOutAdminBooking(
            booking.id,
            token
          );
          break;

        case "cancel":
          result = await cancelAdminBooking(
            booking.id,
            token
          );
          break;

        case "approveCancellation":
          result = await approveAdminCancellation(
            booking.id,
            token
          );
          break;

        case "rejectCancellation":
          result = await rejectAdminCancellation(
            booking.id,
            token
          );
          break;

        default:
          return;
      }

      setSuccess(
        result?.message ||
        "Cập nhật đơn đặt phòng thành công."
      );

      await loadBookings(false);
    } catch (err) {
      setError(
        err.message ||
        "Không thể cập nhật trạng thái đơn."
      );
    } finally {
      setProcessingId(null);
    }
  }

  // ========================================
  // 10. MỞ HỘP THOẠI THU TIỀN
  // ========================================

  function openCollectModal(booking) {
    if (processingId !== null) return;
    if (!canCollectAtHotel(booking)) return;

    setCollectBooking(booking);
    setCollectionNote("");
    setError("");
    setSuccess("");
  }

  function closeCollectModal() {
    if (processingId !== null) return;

    setCollectBooking(null);
    setCollectionNote("");
  }

  // ========================================
  // 11. XÁC NHẬN THU TIỀN
  // ========================================

  async function handleCollectPayment() {
    if (!collectBooking ||
        processingId !== null) {
      return;
    }

    const booking = collectBooking;

    if (!canCollectAtHotel(booking)) {
      setError(
        "Đơn không đủ điều kiện xác nhận thu tiền."
      );

      setCollectBooking(null);
      return;
    }

    const token = getAuthToken();

    if (!token) {
      setCollectBooking(null);
      setError(
        "Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại."
      );
      return;
    }

    setProcessingId(booking.id);
    setError("");
    setSuccess("");

    try {
      const result = await collectAtHotelPayment(
        booking.id,
        collectionNote.trim(),
        token
      );

      // Đóng hộp thoại khi Backend thành công.
      setCollectBooking(null);
      setCollectionNote("");

      setSuccess(
        result?.message ||
        `Đã xác nhận thu tiền đơn #${booking.id}.`
      );

      // Tải dữ liệu thanh toán thực từ SQL Server.
      await loadBookings(false);
    } catch (err) {
      setError(
        err.message ||
        "Không thể xác nhận thu tiền tại khách sạn."
      );

      // Không tự đánh dấu Paid khi API lỗi.
      // Giữ hộp thoại để nhân viên kiểm tra.
    } finally {
      setProcessingId(null);
    }
  }

  // ========================================
  // 12. THỐNG KÊ
  // ========================================

  const totalBookings = bookings.length;

  const paidBookings = bookings.filter(
    b => b.paymentStatus === "Paid"
  ).length;

  const unpaidBookings = bookings.filter(
    b => b.paymentStatus !== "Paid"
  ).length;

  const payOSBookings = bookings.filter(
    b => b.paymentMethod === "PayOS"
  ).length;

  const atHotelBookings = bookings.filter(
    b => b.paymentMethod === "AtHotel"
  ).length;

  const pendingCancellationCount =
    bookings.filter(
      b =>
        b.status === "Confirmed" &&
        b.cancellationRequestPending
    ).length;

  // ========================================
  // 13. LỌC VÀ TÌM KIẾM
  // ========================================

  const filtered = bookings.filter(booking => {
    const matchesBookingStatus =
      filter === "all" ||
      (
        filter === "cancellation_pending"
          ? booking.status === "Confirmed" &&
            booking.cancellationRequestPending
          : booking.status === filter
      );

    const currentPaymentStatus =
      booking.paymentStatus || "Unpaid";

    const matchesPaymentStatus =
      paymentFilter === "all" ||
      (
        paymentFilter === "Unpaid"
          ? currentPaymentStatus === "Unpaid"
          : currentPaymentStatus === paymentFilter
      );

    const keyword = search.trim().toLowerCase();

    const matchesSearch =
      !keyword ||
      String(booking.id).includes(keyword) ||
      String(booking.guestFullName || "")
        .toLowerCase()
        .includes(keyword) ||
      String(booking.customerName || "")
        .toLowerCase()
        .includes(keyword) ||
      String(booking.guestPhone || "")
        .includes(keyword) ||
      String(booking.roomNumber || "")
        .toLowerCase()
        .includes(keyword);

    return (
      matchesBookingStatus &&
      matchesPaymentStatus &&
      matchesSearch
    );
  });

  // ========================================
  // 14. GIAO DIỆN
  // ========================================

  return (
    <div className="space-y-6">

      {/* TIÊU ĐỀ */}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            Quản lý đặt phòng
          </h1>

          <p className="mt-2 text-gray-500">
            Theo dõi đặt phòng và thanh toán từ SQL Server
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
            processingId !== null
          }
          className={
            "flex items-center gap-2 rounded-lg " +
            "bg-white px-4 py-3 font-medium " +
            "text-slate-700 shadow-sm " +
            "hover:bg-slate-50 disabled:opacity-50"
          }
        >
          <RefreshCw
            size={18}
            className={
              refreshing ? "animate-spin" : ""
            }
          />

          {refreshing
            ? "Đang cập nhật..."
            : "Làm mới"}
        </button>
      </div>

      {/* THÔNG BÁO LỖI */}

      {error && (
        <div
          role="alert"
          className={
            "rounded-lg border border-red-200 " +
            "bg-red-50 p-4 text-red-700"
          }
        >
          {error}
        </div>
      )}

      {/* THÔNG BÁO THÀNH CÔNG */}

      {success && (
        <div
          role="status"
          className={
            "rounded-lg border border-green-200 " +
            "bg-green-50 p-4 text-green-700"
          }
        >
          {success}
        </div>
      )}

      {/* THỐNG KÊ TỔNG QUAN */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-gray-500">
            <CalendarCheck size={18} />
            Tổng đơn
          </div>

          <p className="mt-3 text-3xl font-bold text-slate-900">
            {totalBookings}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-gray-500">
            <CheckCircle2 size={18} />
            Đã thanh toán
          </div>

          <p className="mt-3 text-3xl font-bold text-emerald-700">
            {paidBookings}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-gray-500">
            <Wallet size={18} />
            Chưa ghi nhận đã thanh toán
          </div>

          <p className="mt-3 text-3xl font-bold text-amber-700">
            {unpaidBookings}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-gray-500">
            <CreditCard size={18} />
            Chọn payOS
          </div>

          <p className="mt-3 text-3xl font-bold text-blue-700">
            {payOSBookings}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-gray-500">
            <Banknote size={18} />
            Chọn tại khách sạn
          </div>

          <p className="mt-3 text-3xl font-bold text-slate-900">
            {atHotelBookings}
          </p>
        </div>
      </div>

      {/* YÊU CẦU HỦY */}

      {pendingCancellationCount > 0 && (
        <div
          className={
            "rounded-lg border border-orange-200 " +
            "bg-orange-50 p-4 text-sm font-medium " +
            "text-orange-800"
          }
        >
          Có {pendingCancellationCount} yêu cầu hủy
          đang chờ Admin/Staff xử lý.
        </div>
      )}

      {/* LỌC THEO TRẠNG THÁI ĐƠN */}

      <div>
        <h2 className="mb-3 font-semibold text-slate-800">
          Lọc theo trạng thái đặt phòng
        </h2>

        <div className="flex flex-wrap gap-2">
          {bookingFilters.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={
                "rounded-lg px-4 py-2 " +
                "text-sm font-medium transition " +
                (
                  filter === value
                    ? "bg-slate-900 text-white"
                    : "bg-white text-gray-700 hover:bg-slate-100"
                )
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* LỌC THEO TRẠNG THÁI THANH TOÁN */}

      <div>
        <h2 className="mb-3 font-semibold text-slate-800">
          Lọc theo trạng thái thanh toán
        </h2>

        <div className="flex flex-wrap gap-2">
          {paymentFilters.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setPaymentFilter(value)}
              className={
                "rounded-lg px-4 py-2 " +
                "text-sm font-medium transition " +
                (
                  paymentFilter === value
                    ? "bg-amber-500 text-slate-900"
                    : "bg-white text-gray-700 hover:bg-slate-100"
                )
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TÌM KIẾM */}

      <div className="rounded-xl bg-white p-4 shadow-sm">
        <input
          type="search"
          value={search}
          onChange={event =>
            setSearch(event.target.value)
          }
          placeholder={
            "Tìm mã đơn, tên khách, số điện thoại, số phòng..."
          }
          className={
            "w-full rounded-lg border border-slate-200 " +
            "px-4 py-3 outline-none focus:border-amber-500"
          }
        />
      </div>

      {/* TIÊU ĐỀ DANH SÁCH */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Danh sách đặt phòng
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            {filtered.length} đơn phù hợp bộ lọc
          </p>
        </div>

        <span className="flex items-center gap-2 text-sm text-gray-500">
          <ChevronDown size={17} />
          Cuộn bên trong bảng để xem các đơn tiếp theo
        </span>
      </div>

      {/* ======================================
          DANH SÁCH: CHỈ HIỆN KHOẢNG 3 ĐƠN

          Bảng có vùng cuộn dọc riêng.
          Tiêu đề cột được giữ cố định.
          ====================================== */}

      <div
        className={
          "max-h-[540px] overflow-auto " +
          "rounded-xl bg-white shadow-sm"
        }
      >
        {loading ? (
          <div className="p-12 text-center text-gray-500">
            Đang tải danh sách đặt phòng...
          </div>
        ) : (
          <table className="w-full min-w-[1550px] text-left text-sm">
            <thead
              className={
                "sticky top-0 z-10 bg-slate-100 " +
                "shadow-sm"
              }
            >
              <tr>
                <th className="p-4">Mã đơn</th>
                <th className="p-4">Khách hàng</th>
                <th className="p-4">Loại phòng</th>
                <th className="p-4">Nhận / Trả</th>
                <th className="p-4">Số khách</th>
                <th className="p-4">Tổng tiền</th>
                <th className="p-4">Phương thức TT</th>
                <th className="p-4">Thanh toán</th>
                <th className="p-4">Trạng thái đơn</th>
                <th className="p-4">Thao tác</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map(booking => {
                const busy =
                  processingId === booking.id;

                const canCollect =
                  canCollectAtHotel(booking);

                return (
                  <tr
                    key={booking.id}
                    className={
                      "h-[160px] border-t align-top " +
                      "hover:bg-slate-50"
                    }
                  >

                    {/* MÃ ĐƠN */}

                    <td className="p-4">
                      <span className="font-bold text-slate-900">
                        #{booking.id}
                      </span>

                      {booking.createdAt && (
                        <p className="mt-2 text-xs text-gray-400">
                          {formatDateTime(booking.createdAt)}
                        </p>
                      )}
                    </td>

                    {/* KHÁCH HÀNG */}

                    <td className="p-4">
                      <p className="font-semibold text-slate-900">
                        {booking.guestFullName ||
                          booking.customerName ||
                          "Khách vãng lai"}
                      </p>

                      {booking.guestPhone ? (
                        <a
                          href={`tel:${booking.guestPhone}`}
                          className={
                            "mt-2 flex items-center gap-2 " +
                            "text-sm font-medium text-blue-700 " +
                            "hover:underline"
                          }
                        >
                          <Phone size={15} />
                          {booking.guestPhone}
                        </a>
                      ) : (
                        <p className="mt-2 text-xs text-gray-400">
                          Chưa có số điện thoại
                        </p>
                      )}

                      {booking.customerEmail && (
                        <p
                          className={
                            "mt-2 flex items-center gap-2 " +
                            "text-xs text-gray-500"
                          }
                        >
                          <Mail size={14} />

                          <span className="break-all">
                            {booking.customerEmail}
                          </span>
                        </p>
                      )}

                      <p className="mt-2 text-xs text-gray-400">
                        {booking.userId
                          ? "Khách có tài khoản"
                          : "Khách vãng lai"}
                      </p>
                    </td>

                    {/* LOẠI PHÒNG */}

                    <td className="p-4">
                      <p className="font-medium">
                        {booking.roomTypeName}
                      </p>

                      <p
                        className={
                          "mt-2 flex items-center gap-1 " +
                          "text-gray-500"
                        }
                      >
                        <BedDouble size={15} />

                        {booking.roomNumber
                          ? `Phòng ${booking.roomNumber}`
                          : "Chưa phân phòng"}
                      </p>
                    </td>

                    {/* NGÀY LƯU TRÚ */}

                    <td className="p-4">
                      <p>
                        Nhận:{" "}
                        {formatDate(booking.checkIn)}
                      </p>

                      <p className="mt-2 text-gray-500">
                        Trả:{" "}
                        {formatDate(booking.checkOut)}
                      </p>
                    </td>

                    {/* SỐ KHÁCH */}

                    <td className="p-4">
                      {booking.guests}
                    </td>

                    {/* TỔNG TIỀN */}

                    <td className="p-4">
                      <p className="font-bold text-slate-900">
                        {formatMoney(booking.totalAmount)}
                      </p>

                      {Number(
                        booking.discountAmount || 0
                      ) > 0 && (
                        <p className="mt-2 text-xs text-emerald-700">
                          Giảm:{" "}
                          {formatMoney(
                            booking.discountAmount
                          )}
                        </p>
                      )}
                    </td>

                    {/* PHƯƠNG THỨC THANH TOÁN */}

                    <td className="p-4">
                      <PaymentMethodCell
                        booking={booking}
                      />
                    </td>

                    {/* THANH TOÁN */}

                    <td className="p-4">
                      <PaymentStatusCell
                        booking={booking}
                      />
                    </td>

                    {/* TRẠNG THÁI ĐƠN */}

                    <td className="p-4">
                      <span
                        className={
                          "inline-block rounded-full " +
                          "px-3 py-1 text-xs font-semibold " +
                          (
                            statusStyles[booking.status] ||
                            "bg-gray-100 text-gray-700"
                          )
                        }
                      >
                        {statusLabels[booking.status] ||
                          booking.status}
                      </span>

                      {booking.status === "Confirmed" &&
                        booking.cancellationRequestPending && (
                          <div
                            className={
                              "mt-3 max-w-56 rounded-lg " +
                              "border border-orange-200 " +
                              "bg-orange-50 p-3 text-orange-800"
                            }
                          >
                            <p
                              className={
                                "flex items-center gap-2 " +
                                "text-xs font-bold"
                              }
                            >
                              <Clock3 size={16} />
                              Khách yêu cầu hủy
                            </p>

                            {booking.cancellationReason && (
                              <p className="mt-2 break-words text-xs">
                                Lý do:{" "}
                                {booking.cancellationReason}
                              </p>
                            )}

                            <p className="mt-2 text-xs">
                              Đang chờ nhân viên xử lý
                            </p>
                          </div>
                        )}

                      {booking.status === "Confirmed" &&
                        booking.cancellationReviewStatus ===
                          "Rejected" && (
                          <p
                            className={
                              "mt-2 text-xs font-medium " +
                              "text-rose-700"
                            }
                          >
                            Đã từ chối yêu cầu hủy
                          </p>
                        )}
                    </td>

                    {/* THAO TÁC */}

                    <td className="p-4">
                      <div className="flex max-w-[290px] flex-wrap gap-2">

                        {/* XÁC NHẬN ĐÃ THU TIỀN */}

                        {canCollect && (
                          <button
                            type="button"
                            disabled={
                              processingId !== null
                            }
                            onClick={() =>
                              openCollectModal(booking)
                            }
                            className={
                              "flex items-center gap-2 " +
                              "rounded-lg bg-emerald-600 " +
                              "px-3 py-2 font-semibold " +
                              "text-white hover:bg-emerald-700 " +
                              "disabled:opacity-50"
                            }
                          >
                            <Banknote size={16} />

                            {busy
                              ? "Đang xử lý..."
                              : "Xác nhận đã thu tiền"}
                          </button>
                        )}

                        {/* ĐƠN PENDING */}

                        {booking.status === "Pending" && (
                          <>
                            <button
                              type="button"
                              disabled={
                                processingId !== null
                              }
                              onClick={() =>
                                handleAction(
                                  booking,
                                  "confirm"
                                )
                              }
                              className={
                                "flex items-center gap-1 " +
                                "rounded-lg bg-emerald-100 " +
                                "px-3 py-2 text-emerald-700 " +
                                "hover:bg-emerald-200 " +
                                "disabled:opacity-50"
                              }
                            >
                              <CheckCircle2 size={16} />

                              {busy
                                ? "Đang xử lý..."
                                : "Xác nhận"}
                            </button>

                            <button
                              type="button"
                              disabled={
                                processingId !== null
                              }
                              onClick={() =>
                                handleAction(
                                  booking,
                                  "cancel"
                                )
                              }
                              className={
                                "flex items-center gap-1 " +
                                "rounded-lg bg-red-100 " +
                                "px-3 py-2 text-red-700 " +
                                "hover:bg-red-200 " +
                                "disabled:opacity-50"
                              }
                            >
                              <XCircle size={16} />
                              Hủy
                            </button>
                          </>
                        )}

                        {/* ĐƠN CONFIRMED */}

                        {booking.status === "Confirmed" && (
                          booking.cancellationRequestPending ? (
                            <div className="flex flex-col gap-2">
                              <button
                                type="button"
                                disabled={
                                  processingId !== null
                                }
                                onClick={() =>
                                  handleAction(
                                    booking,
                                    "approveCancellation"
                                  )
                                }
                                className={
                                  "flex items-center justify-center " +
                                  "gap-1 rounded-lg bg-emerald-100 " +
                                  "px-3 py-2 text-emerald-800 " +
                                  "hover:bg-emerald-200 " +
                                  "disabled:opacity-50"
                                }
                              >
                                <CheckCircle2 size={16} />

                                {busy
                                  ? "Đang xử lý..."
                                  : "Chấp nhận hủy"}
                              </button>

                              <button
                                type="button"
                                disabled={
                                  processingId !== null
                                }
                                onClick={() =>
                                  handleAction(
                                    booking,
                                    "rejectCancellation"
                                  )
                                }
                                className={
                                  "flex items-center justify-center " +
                                  "gap-1 rounded-lg bg-rose-100 " +
                                  "px-3 py-2 text-rose-800 " +
                                  "hover:bg-rose-200 " +
                                  "disabled:opacity-50"
                                }
                              >
                                <XCircle size={16} />
                                Từ chối hủy
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={
                                  processingId !== null
                                }
                                onClick={() =>
                                  handleAction(
                                    booking,
                                    "checkin"
                                  )
                                }
                                className={
                                  "flex items-center gap-1 " +
                                  "rounded-lg bg-blue-100 " +
                                  "px-3 py-2 text-blue-700 " +
                                  "hover:bg-blue-200 " +
                                  "disabled:opacity-50"
                                }
                              >
                                <LogIn size={16} />
                                Nhận phòng
                              </button>

                              <button
                                type="button"
                                disabled={
                                  processingId !== null
                                }
                                onClick={() =>
                                  handleAction(
                                    booking,
                                    "cancel"
                                  )
                                }
                                className={
                                  "flex items-center gap-1 " +
                                  "rounded-lg bg-red-100 " +
                                  "px-3 py-2 text-red-700 " +
                                  "hover:bg-red-200 " +
                                  "disabled:opacity-50"
                                }
                              >
                                <XCircle size={16} />
                                Hủy
                              </button>
                            </>
                          )
                        )}

                        {/* ĐƠN CHECKED IN */}

                        {booking.status === "CheckedIn" && (
                          <button
                            type="button"
                            disabled={
                              processingId !== null
                            }
                            onClick={() =>
                              handleAction(
                                booking,
                                "checkout"
                              )
                            }
                            className={
                              "flex items-center gap-1 " +
                              "rounded-lg bg-amber-100 " +
                              "px-3 py-2 text-amber-800 " +
                              "hover:bg-amber-200 " +
                              "disabled:opacity-50"
                            }
                          >
                            <LogOut size={16} />
                            Trả phòng
                          </button>
                        )}

                        {/* HOÀN TẤT / HỦY */}

                        {(booking.status === "CheckedOut" ||
                          booking.status === "Cancelled") && (
                          <span className="text-gray-400">
                            Không có thao tác
                          </span>
                        )}
                      </div>
                    </td>

                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {!loading && filtered.length === 0 && (
          <div className="p-10 text-center text-gray-500">
            <CalendarCheck
              size={36}
              className="mx-auto mb-3 opacity-50"
            />

            Không có đơn đặt phòng phù hợp.
          </div>
        )}
      </div>

      {/* CHÚ THÍCH CUỘN VÀ THỐNG KÊ */}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-500">
        <p>
          Tổng cộng:{" "}
          <strong>{bookings.length}</strong> đơn
          {" · "}
          Kết quả lọc:{" "}
          <strong>{filtered.length}</strong> đơn
        </p>

        <p className="flex items-center gap-2">
          <ReceiptText size={16} />
          Trạng thái thanh toán được đọc từ SQL Server.
        </p>
      </div>

      {/* HỘP THOẠI THU TIỀN */}

      <CollectPaymentModal
        booking={collectBooking}
        note={collectionNote}
        setNote={setCollectionNote}
        busy={processingId !== null}
        onClose={closeCollectModal}
        onConfirm={handleCollectPayment}
      />

    </div>
  );
}

export default AdminBookings;
