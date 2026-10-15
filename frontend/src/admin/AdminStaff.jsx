
import { useCallback, useEffect, useState } from "react";

import {
  Users,
  UserPlus,
  Lock,
  Unlock,
  RefreshCw,
  Search,
  Eye,
  EyeOff
} from "lucide-react";

import {
  getAuthToken,
  getAdminStaff,
  createAdminStaff,
  changeAdminStaffStatus
} from "../services/api";

// ==========================================
// ĐỊNH DẠNG NGÀY
// ==========================================

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("vi-VN");
}

const initialForm = {
  fullName: "",
  email: "",
  password: "",
  confirmPassword: ""
};

// ==========================================
// TRANG QUẢN LÝ NHÂN VIÊN
// ==========================================

function AdminStaff() {
  const [staff, setStaff] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changingId, setChangingId] = useState(null);
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ========================================
  // 1. TẢI DANH SÁCH NHÂN VIÊN
  // ========================================

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = getAuthToken();

      if (!token) {
        throw new Error(
          "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
        );
      }

      const result = await getAdminStaff(token);

      setStaff(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(
        err.message || "Không thể tải danh sách nhân viên."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  // ========================================
  // 2. XỬ LÝ THAY ĐỔI FORM
  // ========================================

  function handleInputChange(event) {
    const { name, value } = event.target;

    setForm(prev => ({
      ...prev,
      [name]: value
    }));
  }

  // ========================================
  // 3. TẠO TÀI KHOẢN NHÂN VIÊN
  // ========================================

  async function handleCreateStaff(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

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

    if (form.password !== form.confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setSaving(true);

    try {
      const token = getAuthToken();

      if (!token) {
        throw new Error("Vui lòng đăng nhập lại.");
      }

      const result = await createAdminStaff(token, {
        fullName,
        email,
        password: form.password,
        confirmPassword: form.confirmPassword
      });

      setForm(initialForm);
      setShowPassword(false);

      setSuccess(
        result.message || "Tạo tài khoản nhân viên thành công."
      );

      await loadStaff();
    } catch (err) {
      setError(
        err.message || "Không thể tạo tài khoản nhân viên."
      );
    } finally {
      setSaving(false);
    }
  }

  // ========================================
  // 4. KHÓA / MỞ KHÓA NHÂN VIÊN
  // ========================================

  async function handleChangeStatus(user) {
    const nextStatus = !user.isActive;

    const action = nextStatus ? "mở khóa" : "khóa";

    const confirmed = window.confirm(
      `Bạn có chắc muốn ${action} tài khoản "${user.fullName}"?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setChangingId(user.id);

    try {
      const token = getAuthToken();

      if (!token) {
        throw new Error("Vui lòng đăng nhập lại.");
      }

      const result = await changeAdminStaffStatus(
        token,
        user.id,
        nextStatus
      );

      setSuccess(
        result.message ||
          `Đã ${action} tài khoản nhân viên.`
      );

      await loadStaff();
    } catch (err) {
      setError(
        err.message || "Không thể cập nhật trạng thái."
      );
    } finally {
      setChangingId(null);
    }
  }

  // ========================================
  // 5. THỐNG KÊ
  // ========================================

  const totalStaff = staff.length;

  const activeStaff = staff.filter(
    user => user.isActive
  ).length;

  const lockedStaff = staff.filter(
    user => !user.isActive
  ).length;

  const keyword = search.trim().toLowerCase();

  const filteredStaff = staff.filter(user => {
    return (
      (user.fullName || "")
        .toLowerCase()
        .includes(keyword) ||
      (user.email || "")
        .toLowerCase()
        .includes(keyword)
    );
  });

  // ========================================
  // 6. GIAO DIỆN
  // ========================================

  return (
    <div className="space-y-7">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            Quản lý nhân viên
          </h1>

          <p className="mt-2 text-gray-500">
            Tạo tài khoản và quản lý quyền hoạt động
            của nhân viên khách sạn
          </p>
        </div>

        <button
          type="button"
          onClick={loadStaff}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg bg-white px-4 py-3 font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={loading ? "animate-spin" : ""}
          />
          Làm mới
        </button>
      </div>

      {/* THÔNG BÁO */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-4 text-green-700"
        >
          {success}
        </div>
      )}

      {/* THỐNG KÊ */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-gray-500">
              Tổng nhân viên
            </p>
            <Users className="text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-bold">
            {totalStaff}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-gray-500">
              Đang hoạt động
            </p>
            <Unlock className="text-green-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-green-700">
            {activeStaff}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-gray-500">
              Đã khóa
            </p>
            <Lock className="text-red-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-red-700">
            {lockedStaff}
          </p>
        </div>
      </div>

      {/* FORM TẠO NHÂN VIÊN */}
      <div className="rounded-xl bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <UserPlus className="text-amber-600" />
          <h2 className="text-xl font-bold text-slate-900">
            Thêm nhân viên mới
          </h2>
        </div>

        <form
          onSubmit={handleCreateStaff}
          className="grid gap-4 md:grid-cols-2"
        >
          <div>
            <label
              htmlFor="staff-name"
              className="mb-2 block text-sm font-medium"
            >
              Họ và tên
            </label>

            <input
              id="staff-name"
              name="fullName"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={form.fullName}
              onChange={handleInputChange}
              placeholder="Nhập họ tên nhân viên"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label
              htmlFor="staff-email"
              className="mb-2 block text-sm font-medium"
            >
              Email đăng nhập
            </label>

            <input
              id="staff-email"
              name="email"
              type="email"
              required
              maxLength={255}
              value={form.email}
              onChange={handleInputChange}
              placeholder="staff@example.com"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label
              htmlFor="staff-password"
              className="mb-2 block text-sm font-medium"
            >
              Mật khẩu ban đầu
            </label>

            <div className="relative">
              <input
                id="staff-password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={form.password}
                onChange={handleInputChange}
                placeholder="Ít nhất 8 ký tự"
                className="w-full rounded-lg border border-gray-300 px-4 py-3 pr-12 outline-none focus:border-amber-500"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={
                  showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                }
                className="absolute right-3 top-3 text-gray-500"
              >
                {showPassword ? (
                  <EyeOff size={20} />
                ) : (
                  <Eye size={20} />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="staff-confirm-password"
              className="mb-2 block text-sm font-medium"
            >
              Xác nhận mật khẩu
            </label>

            <input
              id="staff-confirm-password"
              name="confirmPassword"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={handleInputChange}
              placeholder="Nhập lại mật khẩu"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-amber-500"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-lg bg-amber-600 px-6 py-3 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <UserPlus size={19} />
              {saving
                ? "Đang tạo tài khoản..."
                : "Tạo tài khoản nhân viên"}
            </button>
          </div>
        </form>
      </div>

      {/* DANH SÁCH NHÂN VIÊN */}
      <div className="rounded-xl bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <h2 className="text-xl font-bold text-slate-900">
            Danh sách nhân viên
          </h2>

          <div className="relative w-full sm:w-72">
            <Search
              size={18}
              className="absolute left-3 top-3 text-gray-400"
            />

            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Tìm theo tên hoặc email..."
              className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-gray-500">
            Đang tải danh sách nhân viên...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-4">Mã NV</th>
                  <th className="p-4">Họ tên</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Ngày tạo</th>
                  <th className="p-4">Trạng thái</th>
                  <th className="p-4 text-center">Thao tác</th>
                </tr>
              </thead>

              <tbody>
                {filteredStaff.map(user => (
                  <tr
                    key={user.id}
                    className="border-t hover:bg-slate-50"
                  >
                    <td className="p-4 font-semibold">
                      #{user.id}
                    </td>

                    <td className="p-4 font-medium">
                      {user.fullName}
                    </td>

                    <td className="p-4 text-gray-600">
                      {user.email}
                    </td>

                    <td className="p-4">
                      {formatDate(user.createdAt)}
                    </td>

                    <td className="p-4">
                      {user.isActive ? (
                        <span className="rounded-full bg-green-100 px-3 py-1 font-semibold text-green-700">
                          Đang hoạt động
                        </span>
                      ) : (
                        <span className="rounded-full bg-red-100 px-3 py-1 font-semibold text-red-700">
                          Đã khóa
                        </span>
                      )}
                    </td>

                    <td className="p-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleChangeStatus(user)}
                        disabled={changingId === user.id}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 font-medium disabled:opacity-50 ${
                          user.isActive
                            ? "bg-red-100 text-red-700 hover:bg-red-200"
                            : "bg-green-100 text-green-700 hover:bg-green-200"
                        }`}
                      >
                        {user.isActive ? (
                          <>
                            <Lock size={16} />
                            Khóa
                          </>
                        ) : (
                          <>
                            <Unlock size={16} />
                            Mở khóa
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredStaff.length === 0 && (
              <div className="p-10 text-center text-gray-500">
                {staff.length === 0
                  ? "Chưa có nhân viên nào."
                  : "Không tìm thấy nhân viên phù hợp."}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default AdminStaff;
