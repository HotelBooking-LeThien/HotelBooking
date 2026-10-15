
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LockKeyhole } from "lucide-react";

import {
  adminLogin,
  saveAdminToken
} from "../services/api";

function AdminLogin() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const result = await adminLogin(email, password);

      saveAdminToken(result.accessToken);

      navigate("/admin/rooms", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-5">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg"
      >
        <div className="mb-6 flex justify-center">
          <div className="rounded-full bg-amber-100 p-4">
            <LockKeyhole
              size={32}
              className="text-amber-600"
            />
          </div>
        </div>

        <h1 className="text-center text-2xl font-bold">
          Đăng nhập Admin
        </h1>

        <p className="mt-2 text-center text-gray-500">
          Hệ thống quản trị HotelBooking
        </p>

        {error && (
          <p className="mt-5 rounded-lg bg-red-50 p-3 text-red-600">
            {error}
          </p>
        )}

        <label className="mt-7 block">
          <span className="font-medium">Email Admin</span>

          <input
            required
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Nhập email Admin"
            className="mt-2 w-full rounded-lg border border-gray-300 p-3"
          />
        </label>

        <label className="mt-5 block">
          <span className="font-medium">Mật khẩu</span>

          <input
            required
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Nhập mật khẩu"
            className="mt-2 w-full rounded-lg border border-gray-300 p-3"
          />
        </label>

        <button
          disabled={loading}
          type="submit"
          className="mt-7 w-full rounded-lg bg-amber-500 p-3 font-bold text-slate-900 disabled:opacity-50"
        >
          {loading ? "Đang đăng nhập..." : "Đăng nhập"}
        </button>
      </form>
    </main>
  );
}

export default AdminLogin;
