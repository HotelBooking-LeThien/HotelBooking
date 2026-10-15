
import { Link, Navigate, useLocation } from "react-router-dom";
import { ShieldAlert, LoaderCircle, ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext";

function AdminOnlyGuard({ children }) {
  const location = useLocation();
  const { user, loading, isAuthenticated } = useAuth();

  // Đang xác minh phiên đăng nhập
  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-3">
        <LoaderCircle
          size={28}
          className="animate-spin text-amber-600"
        />
        <p>Đang xác minh quyền truy cập...</p>
      </div>
    );
  }

  // Chưa đăng nhập mới chuyển đến Login
  if (!isAuthenticated || !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname }}
      />
    );
  }

  // Có đăng nhập nhưng không có quyền Admin
  if (user.role !== "Admin") {
    return (
      <div className="flex min-h-[65vh] items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg rounded-2xl bg-white p-10 text-center shadow-sm">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-50">
            <ShieldAlert
              size={42}
              className="text-red-500"
            />
          </div>

          <h1 className="mt-6 text-2xl font-bold text-slate-900">
            Bạn không có quyền truy cập
          </h1>

          <p className="mt-3 text-gray-600">
            Tài khoản của bạn không được cấp quyền
            sử dụng chức năng này.
          </p>

          <p className="mt-2 text-sm text-gray-500">
            Vui lòng liên hệ quản trị viên nếu cần hỗ trợ.
          </p>

          <Link
            to="/admin"
            className="mt-7 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-3 font-semibold text-slate-900 hover:bg-amber-600"
          >
            <ArrowLeft size={18} />
            Quay về Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // Chỉ Admin được xem nội dung
  return children;
}

export default AdminOnlyGuard;
