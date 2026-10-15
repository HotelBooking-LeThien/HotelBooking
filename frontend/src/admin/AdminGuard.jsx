
import { Navigate, useLocation, Link } from "react-router-dom";

import {
  ShieldAlert,
  LoaderCircle
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

// ==========================================
// BẢO VỆ KHU VỰC QUẢN LÝ HOTELBOOKING
//
// Admin: Có quyền vào khu vực quản lý
// Staff: Có quyền vào khu vực quản lý
// Customer: Không có quyền
//
// Các trang riêng của Admin sẽ được
// bảo vệ riêng trong App.jsx.
// ==========================================

function AdminGuard({ children }) {
  const location = useLocation();

  const {
    user,
    loading,
    isAuthenticated
  } = useAuth();

  // ========================================
  // 1. ĐỢI XÁC MINH JWT
  // ========================================

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100">
        <LoaderCircle
          size={36}
          className="animate-spin text-amber-600"
        />

        <p className="text-gray-600">
          Đang xác minh tài khoản...
        </p>
      </div>
    );
  }

  // ========================================
  // 2. CHƯA ĐĂNG NHẬP
  // ========================================

  if (!isAuthenticated || !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: location.pathname
        }}
      />
    );
  }

  // ========================================
  // 3. KIỂM TRA VAI TRÒ
  // ========================================

  const isAdmin = user.role === "Admin";
  const isStaff = user.role === "Staff";

  const isManagement = isAdmin || isStaff;

  // Chỉ Admin và Staff được vào khu vực quản lý
  if (!isManagement) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
        <div className="w-full max-w-lg rounded-2xl bg-white p-8 text-center shadow-lg">

          <ShieldAlert
            size={48}
            className="mx-auto text-red-500"
          />

          <h1 className="mt-5 text-2xl font-bold text-slate-900">
            Không có quyền truy cập
          </h1>

          <p className="mt-3 text-gray-600">
            Tài khoản của bạn không có quyền truy cập
            khu vực quản lý khách sạn HotelBooking.
          </p>

          <Link
            to="/"
            className="mt-6 inline-block rounded-lg bg-amber-500 px-6 py-3 font-semibold text-slate-900 hover:bg-amber-600"
          >
            Về trang chủ
          </Link>

        </div>
      </main>
    );
  }

  // ========================================
  // 4. ADMIN HOẶC STAFF HỢP LỆ
  // ========================================

  return children;
}

export default AdminGuard;
