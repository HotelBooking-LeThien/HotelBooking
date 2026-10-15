
import { useState } from "react";
import {
  Link,
  useNavigate
} from "react-router-dom";

import {
  Hotel,
  UserRound,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  UserPlus
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: ""
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function updateField(field, value) {
    setForm(previous => ({
      ...previous,
      [field]: value
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (loading) return;

    setError("");

    const fullName = form.fullName.trim();
    const email = form.email.trim().toLowerCase();

    if (fullName.length < 2) {
      setError("Họ tên phải có ít nhất 2 ký tự.");
      return;
    }

    if (form.password.length < 8) {
      setError("Mật khẩu phải có ít nhất 8 ký tự.");
      return;
    }

    if (form.password.length > 128) {
      setError("Mật khẩu không được vượt quá 128 ký tự.");
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setLoading(true);

    try {
      // Gọi POST /api/auth/register qua AuthContext
      await register({
        fullName,
        email,
        password: form.password,
        confirmPassword: form.confirmPassword
      });

      // Đăng ký thành công, chuyển đến Login.
      // Không tự đăng nhập vì API đăng ký chưa phát JWT.
      navigate("/login", {
        replace: true,
        state: {
          registered: true,
          email
        }
      });
    } catch (err) {
      if (err.status === 409) {
        setError(
          "Email này đã được đăng ký. Vui lòng sử dụng email khác."
        );
      } else {
        setError(
          err.message ||
          "Đăng ký thất bại. Vui lòng thử lại."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-[80vh] items-center justify-center bg-slate-100 px-4 py-12">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg"
      >
        {/* LOGO */}
        <div className="mb-5 flex justify-center">
          <div className="rounded-full bg-amber-100 p-4">
            <Hotel
              size={32}
              className="text-amber-600"
            />
          </div>
        </div>

        <h1 className="text-center text-3xl font-bold text-slate-900">
          Đăng ký tài khoản
        </h1>

        <p className="mt-3 text-center text-sm text-gray-500">
          Tạo tài khoản khách hàng HotelBooking
          để đặt phòng và quản lý lịch lưu trú.
        </p>

        {/* LỖI */}
        {error && (
          <div
            role="alert"
            className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* HỌ TÊN */}
        <label className="mt-7 block">
          <span className="font-medium text-slate-800">
            Họ và tên
          </span>

          <div className="relative mt-2">
            <UserRound
              size={19}
              className="absolute left-3 top-3.5 text-gray-400"
            />

            <input
              required
              type="text"
              maxLength={100}
              minLength={2}
              autoComplete="name"
              value={form.fullName}
              onChange={e =>
                updateField("fullName", e.target.value)
              }
              placeholder="Nguyễn Văn A"
              className="w-full rounded-lg border border-gray-300 py-3 pl-11 pr-3 outline-none focus:border-amber-500"
            />
          </div>
        </label>

        {/* EMAIL */}
        <label className="mt-5 block">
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
              maxLength={255}
              value={form.email}
              onChange={e =>
                updateField("email", e.target.value)
              }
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
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={form.password}
              onChange={e =>
                updateField("password", e.target.value)
              }
              placeholder="Ít nhất 8 ký tự"
              className="w-full rounded-lg border border-gray-300 py-3 pl-11 pr-12 outline-none focus:border-amber-500"
            />

            <button
              type="button"
              onClick={() =>
                setShowPassword(previous => !previous)
              }
              aria-label={
                showPassword
                  ? "Ẩn mật khẩu"
                  : "Hiện mật khẩu"
              }
              className="absolute right-3 top-3.5 text-gray-500"
            >
              {showPassword
                ? <EyeOff size={20} />
                : <Eye size={20} />}
            </button>
          </div>
        </label>

        {/* XÁC NHẬN MẬT KHẨU */}
        <label className="mt-5 block">
          <span className="font-medium text-slate-800">
            Xác nhận mật khẩu
          </span>

          <div className="relative mt-2">
            <LockKeyhole
              size={19}
              className="absolute left-3 top-3.5 text-gray-400"
            />

            <input
              required
              type={
                showConfirmPassword
                  ? "text"
                  : "password"
              }
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={e =>
                updateField(
                  "confirmPassword",
                  e.target.value
                )
              }
              placeholder="Nhập lại mật khẩu"
              className="w-full rounded-lg border border-gray-300 py-3 pl-11 pr-12 outline-none focus:border-amber-500"
            />

            <button
              type="button"
              onClick={() =>
                setShowConfirmPassword(previous => !previous)
              }
              aria-label={
                showConfirmPassword
                  ? "Ẩn mật khẩu"
                  : "Hiện mật khẩu"
              }
              className="absolute right-3 top-3.5 text-gray-500"
            >
              {showConfirmPassword
                ? <EyeOff size={20} />
                : <Eye size={20} />}
            </button>
          </div>
        </label>

        {/* NÚT ĐĂNG KÝ */}
        <button
          type="submit"
          disabled={loading}
          className="mt-7 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 p-3 font-bold text-slate-900 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <UserPlus size={19} />
          {loading
            ? "Đang tạo tài khoản..."
            : "Đăng ký tài khoản"}
        </button>

        <p className="mt-6 text-center text-sm text-gray-600">
          Đã có tài khoản?{" "}
          <Link
            to="/login"
            className="font-semibold text-amber-600 hover:underline"
          >
            Đăng nhập
          </Link>
        </p>
      </form>
    </main>
  );
}

export default Register;
