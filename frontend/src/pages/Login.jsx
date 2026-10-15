
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  Hotel,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  LogIn
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

function Login() {
  const navigate = useNavigate();

  const { login, logout } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ==========================================
  // 1. XỬ LÝ ĐĂNG NHẬP
  // ==========================================

  async function handleSubmit(e) {
    e.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      // AuthContext gọi POST /api/auth/login
      const user = await login({
        email: email.trim().toLowerCase(),
        password
      });

      // Vai trò lấy từ Backend, không lấy từ form
      const role = user?.role;

      // ======================================
      // ADMIN - QUẢN TRỊ VIÊN
      // ======================================

      if (role === "Admin") {
        navigate("/admin", {
          replace: true
        });
        return;
      }

      // ======================================
      // STAFF - NHÂN VIÊN
      // ======================================

      if (role === "Staff") {
        navigate("/admin", {
          replace: true
        });
        return;
      }

      // ======================================
      // CUSTOMER - KHÁCH HÀNG
      // ======================================

      if (role === "Customer") {
        navigate("/rooms", {
          replace: true
        });
        return;
      }

      // Vai trò không hợp lệ
      // Xóa phiên đăng nhập vừa tạo (nếu có)
      logout();

      setError(
        "Tài khoản không có quyền truy cập hợp lệ."
      );
    } catch (err) {
      setError(
        err.message ||
          "Đăng nhập thất bại. Vui lòng thử lại."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // 2. GIAO DIỆN ĐĂNG NHẬP
  // ==========================================

  return (
    <main className="flex min-h-[80vh] items-center justify-center bg-slate-100 px-4 py-12">

      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg"
      >

        {/* BIỂU TƯỢNG */}
        <div className="mb-5 flex justify-center">
          <div className="rounded-full bg-amber-100 p-4">
            <Hotel
              size={32}
              className="text-amber-600"
            />
          </div>
        </div>

        {/* TIÊU ĐỀ */}
        <h1 className="text-center text-3xl font-bold text-slate-900">
          Đăng nhập
        </h1>

        <p className="mt-3 text-center text-sm text-gray-500">
          Đăng nhập tài khoản HotelBooking để tiếp tục.
        </p>

        {/* THÔNG BÁO LỖI */}
        {error && (
          <div
            role="alert"
            className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* EMAIL */}
        <label className="mt-7 block">
          <span className="font-medium text-slate-800">
            Email
          </span>

          <div className="relative mt-2">
            <Mail
              size={19}
              className="absolute left-3 top-3.5 text-gray-400"
            />

            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="example@gmail.com"
              className="w-full rounded-lg border border-gray-300 py-3 pl-11 pr-3 outline-none focus:border-amber-500"
            />
          </div>
        </label>

        {/* MẬT KHẨU */}
        <label className="mt-5 block">
          <span className="font-medium text-slate-800">
            Mật khẩu
          </span>

          <div className="relative mt-2">
            <LockKeyhole
              size={19}
              className="absolute left-3 top-3.5 text-gray-400"
            />

            <input
              required
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu"
              className="w-full rounded-lg border border-gray-300 py-3 pl-11 pr-12 outline-none focus:border-amber-500"
            />

            <button
              type="button"
              onClick={() => setShowPassword(v => !v)}
              aria-label={
                showPassword
                  ? "Ẩn mật khẩu"
                  : "Hiện mật khẩu"
              }
              className="absolute right-3 top-3.5 text-gray-500 hover:text-slate-900"
            >
              {showPassword ? (
                <EyeOff size={20} />
              ) : (
                <Eye size={20} />
              )}
            </button>
          </div>
        </label>

        {/* NÚT ĐĂNG NHẬP */}
        <button
          type="submit"
          disabled={loading}
          className="mt-7 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 p-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <LogIn size={19} />

          {loading
            ? "Đang đăng nhập..."
            : "Đăng nhập"}
        </button>

        {/* LIÊN KẾT ĐĂNG KÝ */}
        <p className="mt-6 text-center text-sm text-gray-600">
          Chưa có tài khoản?{" "}
          <Link
            to="/register"
            className="font-semibold text-amber-600 hover:underline"
          >
            Đăng ký ngay
          </Link>
        </p>

      </form>
    </main>
  );
}

export default Login;
