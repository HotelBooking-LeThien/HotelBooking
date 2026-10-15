
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Clock3,
  AlertTriangle,
  RefreshCw
} from "lucide-react";

import { getPayOSPaymentStatus } from "../services/api";

const POLL_INTERVAL_MS = 5000;
const MAX_ATTEMPTS = 12;

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + "đ";
}

export default function PaymentResult({ cancelled = false }) {
  const [searchParams] = useSearchParams();

  const bookingId = Number(searchParams.get("bookingId"));

  const [phone, setPhone] = useState(() => {
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return "";
    }

    return (
      sessionStorage.getItem(
        `hotel_payment_phone_${bookingId}`
      ) || ""
    );
  });

  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [watching, setWatching] = useState(true);

  const validBookingId =
    Number.isSafeInteger(bookingId) && bookingId > 0;

  const validPhone = /^0[0-9]{9}$/.test(phone.trim());

  // Thử tra cứu một lần ngay khi quay về website.
  // Nếu trạng thái Pending, kiểm tra định kỳ.
  useEffect(() => {
    if (!validBookingId || !validPhone || !watching) {
      return;
    }

    if (payment?.paymentStatus === "Paid") {
      return;
    }

    if (attempts >= MAX_ATTEMPTS) {
      return;
    }

    let active = true;

    const timeout = setTimeout(
      async () => {
        setLoading(true);

        try {
          const result = await getPayOSPaymentStatus(
            bookingId,
            phone.trim()
          );

          if (!active) return;

          setPayment(result);
          setError("");

          if (result.paymentStatus === "Paid") {
            setWatching(false);
          }
        } catch (err) {
          if (!active) return;

          setError(
            err.message ||
            "Không thể kiểm tra trạng thái thanh toán."
          );
        } finally {
          if (active) {
            setLoading(false);
            setAttempts((value) => value + 1);
          }
        }
      },
      attempts === 0 ? 0 : POLL_INTERVAL_MS
    );

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [
    bookingId,
    phone,
    validBookingId,
    validPhone,
    watching,
    attempts,
    payment?.paymentStatus
  ]);

  function handleCheckAgain() {
    if (!validPhone) {
      setError("Vui lòng nhập số điện thoại hợp lệ.");
      return;
    }

    sessionStorage.setItem(
      `hotel_payment_phone_${bookingId}`,
      phone.trim()
    );

    setError("");
    setAttempts(0);
    setWatching(true);
  }

  const status = payment?.paymentStatus ?? "Unknown";

  const paid = status === "Paid";

  const unpaidStatuses = [
    "Unpaid",
    "Pending"
  ];

  const isWaiting =
    status === "Unknown" ||
    unpaidStatuses.includes(status);

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <div className="rounded-2xl bg-white p-8 shadow-lg">
        <div className="mb-5 flex justify-center">
          {paid ? (
            <CheckCircle2
              size={64}
              className="text-green-600"
            />
          ) : cancelled ? (
            <AlertTriangle
              size={64}
              className="text-amber-500"
            />
          ) : (
            <Clock3
              size={64}
              className="text-amber-500"
            />
          )}
        </div>

        <h1 className="text-center text-2xl font-bold">
          {paid
            ? "Thanh toán đã được xác nhận"
            : cancelled
              ? "Bạn đã quay lại từ trang hủy thanh toán"
              : "Kiểm tra kết quả thanh toán"}
        </h1>

        <p className="mt-3 text-center text-gray-600">
          {paid
            ? "HotelBooking đã ghi nhận thanh toán từ hệ thống payOS."
            : cancelled
              ? "Việc quay lại từ trang hủy không tự động chứng minh giao dịch đã bị hủy. Hãy kiểm tra trạng thái bên dưới."
              : "Hệ thống đang kiểm tra kết quả giao dịch từ Backend."}
        </p>

        {!validBookingId ? (
          <p className="mt-6 rounded-lg bg-red-50 p-4 text-red-700">
            URL không có mã đặt phòng hợp lệ.
            Vui lòng tra cứu đơn để kiểm tra lại.
          </p>
        ) : (
          <>
            <div className="mt-6 rounded-xl bg-gray-50 p-5">
              <p className="text-sm text-gray-500">
                Mã đặt phòng
              </p>

              <p className="text-2xl font-bold text-amber-700">
                #{bookingId}
              </p>
            </div>

            {!validPhone && (
              <form
                className="mt-6"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleCheckAgain();
                }}
              >
                <label
                  htmlFor="payment-phone"
                  className="block font-medium"
                >
                  Số điện thoại người đặt
                </label>

                <input
                  id="payment-phone"
                  type="tel"
                  value={phone}
                  maxLength={10}
                  inputMode="numeric"
                  placeholder="Nhập số điện thoại đặt phòng"
                  onChange={(event) => {
                    setPhone(
                      event.target.value.replace(/\D/g, "")
                    );
                    setPayment(null);
                    setAttempts(0);
                    setWatching(true);
                  }}
                  className="mt-2 w-full rounded-lg border p-3"
                />

                <button
                  type="submit"
                  className="mt-3 w-full rounded-lg bg-amber-500 px-5 py-3 font-semibold"
                >
                  Kiểm tra thanh toán
                </button>
              </form>
            )}

            {validPhone && (
              <div className="mt-6 rounded-xl border p-5">
                <h2 className="font-semibold">
                  Trạng thái thanh toán
                </h2>

                {paid ? (
                  <p className="mt-3 font-bold text-green-700">
                    Đã thanh toán
                  </p>
                ) : isWaiting ? (
                  <p className="mt-3 text-amber-700">
                    {loading
                      ? "Đang kiểm tra giao dịch..."
                      : "Chưa có xác nhận đã thanh toán."}
                  </p>
                ) : (
                  <p className="mt-3 text-red-700">
                    {status === "Cancelled"
                      ? "Giao dịch được ghi nhận là đã hủy."
                      : status === "Expired"
                        ? "Giao dịch đã hết hạn trong hệ thống."
                        : `Trạng thái: ${status}`}
                  </p>
                )}

                {payment && (
                  <div className="mt-4 space-y-2 text-sm">
                    <p>
                      <strong>Số tiền đơn:</strong>{" "}
                      {formatMoney(payment.amount)}
                    </p>

                    <p>
                      <strong>Trạng thái đặt phòng:</strong>{" "}
                      {payment.bookingStatus}
                    </p>

                    {payment.paidAt && (
                      <p>
                        <strong>Thời gian ghi nhận:</strong>{" "}
                        {new Date(
                          payment.paidAt
                        ).toLocaleString("vi-VN")}
                      </p>
                    )}
                  </div>
                )}

                {error && (
                  <p
                    role="alert"
                    className="mt-4 rounded-lg bg-red-50 p-3 text-red-700"
                  >
                    {error}
                  </p>
                )}

                {!paid &&
                  attempts >= MAX_ATTEMPTS &&
                  isWaiting && (
                    <p className="mt-4 text-sm text-gray-600">
                      Chưa nhận được xác nhận sau khoảng
                      một phút. Nếu bạn đã chuyển tiền,
                      đừng thanh toán lần nữa ngay.
                      Hãy kiểm tra lại hoặc liên hệ
                      khách sạn để đối soát.
                    </p>
                  )}

                {!paid && (
                  <button
                    type="button"
                    onClick={handleCheckAgain}
                    disabled={loading}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg border px-5 py-3 font-semibold disabled:opacity-50"
                  >
                    <RefreshCw size={17} />
                    Kiểm tra lại
                  </button>
                )}
              </div>
            )}
          </>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            to="/booking-lookup"
            className="rounded-lg bg-amber-500 px-6 py-3 font-semibold text-slate-900 hover:bg-amber-400"
          >
            Tra cứu đặt phòng
          </Link>

          <Link
            to="/"
            className="rounded-lg border px-6 py-3 font-semibold hover:bg-gray-50"
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    </main>
  );
}
