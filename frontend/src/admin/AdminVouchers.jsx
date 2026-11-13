
import { useCallback, useEffect, useState } from "react";

import {
  Ticket,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle
} from "lucide-react";

// ==========================================
// CẤU HÌNH API
// ==========================================

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5050"
).replace(/\/+$/, "");

// ==========================================
// HÀM HỖ TRỢ
// ==========================================

function toDateTimeLocal(date) {
  const offset = date.getTimezoneOffset();

  return new Date(
    date.getTime() - offset * 60000
  ).toISOString().slice(0, 16);
}

function createInitialForm() {
  const now = new Date();

  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + 30);

  return {
    code: "",
    name: "",
    description: "",
    discountType: "Percentage",
    discountValue: "10",
    maxDiscountAmount: "",
    minOrderAmount: "0",
    usageLimit: "",
    startAt: toDateTimeLocal(now),
    endAt: toDateTimeLocal(endDate),
    isActive: true
  };
}

function getField(item, ...names) {
  for (const name of names) {
    if (item?.[name] !== undefined) {
      return item[name];
    }
  }

  return null;
}

function formatVND(value) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("vi-VN");
}

// ==========================================
// COMPONENT ADMIN VOUCHERS
// ==========================================

function AdminVouchers() {
  const token = sessionStorage.getItem("hotel_auth_token");

  const [vouchers, setVouchers] = useState([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");

  const [form, setForm] = useState(createInitialForm);

  // ========================================
  // LẤY DANH SÁCH MÃ GIẢM GIÁ
  // ========================================

  const loadVouchers = useCallback(async () => {
    if (!token) {
      setError("Không tìm thấy token đăng nhập. Vui lòng đăng nhập lại.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/vouchers/admin`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.message ||
          data?.title ||
          `Không thể tải danh sách mã giảm giá (${response.status}).`
        );
      }

      const rows = Array.isArray(data)
        ? data
        : data?.data ||
          data?.items ||
          data?.vouchers ||
          [];

      setVouchers(Array.isArray(rows) ? rows : []);

    } catch (err) {
      setError(err.message || "Không thể tải dữ liệu.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadVouchers();
  }, [loadVouchers]);

  // ========================================
  // THAY ĐỔI FORM
  // ========================================

  function handleChange(e) {
    const { name, value, type, checked } = e.target;

    setForm(prev => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value
    }));
  }

  // ========================================
  // TẠO MÃ GIẢM GIÁ
  // ========================================

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!token) {
      setError("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.");
      return;
    }

    if (!form.code.trim() || !form.name.trim()) {
      setError("Vui lòng nhập mã và tên chương trình giảm giá.");
      return;
    }

    const discountValue = Number(form.discountValue);

    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      setError("Giá trị giảm giá phải lớn hơn 0.");
      return;
    }

    if (
      form.discountType === "Percentage" &&
      discountValue > 100
    ) {
      setError("Mức giảm theo phần trăm không được vượt quá 100%.");
      return;
    }

    if (new Date(form.endAt) <= new Date(form.startAt)) {
      setError("Ngày kết thúc phải sau ngày bắt đầu.");
      return;
    }

    const payload = {
      Code: form.code.trim().toUpperCase(),
      Name: form.name.trim(),
      Description: form.description.trim() || null,

      DiscountType: form.discountType,
      DiscountValue: discountValue,

      MaxDiscountAmount:
        form.maxDiscountAmount === ""
          ? null
          : Number(form.maxDiscountAmount),

      MinOrderAmount: Number(form.minOrderAmount || 0),

      UsageLimit:
        form.usageLimit === ""
          ? null
          : Number(form.usageLimit),

      StartAt: new Date(form.startAt).toISOString(),
      EndAt: new Date(form.endAt).toISOString(),

      IsActive: form.isActive
    };

    if (
      payload.MaxDiscountAmount !== null &&
      payload.MaxDiscountAmount < 0
    ) {
      setError("Số tiền giảm tối đa không hợp lệ.");
      return;
    }

    if (
      payload.MinOrderAmount < 0 ||
      (payload.UsageLimit !== null && payload.UsageLimit <= 0)
    ) {
      setError("Đơn tối thiểu hoặc giới hạn lượt sử dụng không hợp lệ.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/vouchers/admin`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        }
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.message ||
          data?.title ||
          data?.detail ||
          "Không thể tạo mã giảm giá."
        );
      }

      setSuccess("Tạo mã giảm giá thành công!");

      setForm(createInitialForm());

      await loadVouchers();

    } catch (err) {
      setError(err.message || "Có lỗi xảy ra khi tạo mã.");
    } finally {
      setSaving(false);
    }
  }

  // ========================================
  // TÌM KIẾM MÃ GIẢM GIÁ
  // ========================================

  const filteredVouchers = vouchers.filter(voucher => {
    const code = getField(voucher, "code", "Code") || "";
    const name = getField(voucher, "name", "Name") || "";

    const keyword = search.toLowerCase();

    return (
      code.toLowerCase().includes(keyword) ||
      name.toLowerCase().includes(keyword)
    );
  });

  // ========================================
  // THỐNG KÊ
  // ========================================

  const activeCount = vouchers.filter(voucher =>
    getField(voucher, "isActive", "IsActive") === true
  ).length;

  // ========================================
  // GIAO DIỆN
  // ========================================

  return (
    <div className="space-y-6">

      {/* TIÊU ĐỀ */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <h1 className="text-3xl font-bold text-slate-800">
            Quản lý mã giảm giá
          </h1>

          <p className="mt-2 text-slate-500">
            Tạo và quản lý các chương trình ưu đãi cho khách hàng
          </p>
        </div>

        <button
          type="button"
          onClick={loadVouchers}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg bg-white px-5 py-3 font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={loading ? "animate-spin" : ""}
          />

          Làm mới
        </button>

      </div>

      {/* THỐNG KÊ */}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">

            <p className="text-slate-500">
              Tổng mã giảm giá
            </p>

            <Ticket className="text-blue-600" size={24} />

          </div>

          <p className="mt-3 text-3xl font-bold text-slate-800">
            {vouchers.length}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">

            <p className="text-slate-500">
              Mã đang kích hoạt
            </p>

            <CheckCircle2 className="text-green-600" size={24} />

          </div>

          <p className="mt-3 text-3xl font-bold text-green-600">
            {activeCount}
          </p>
        </div>

      </div>

      {/* THÔNG BÁO */}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          <AlertCircle size={20} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-4 text-green-700">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
          <p>{success}</p>
        </div>
      )}

      {/* FORM TẠO MÃ */}

      <div className="rounded-xl bg-white p-6 shadow-sm">

        <div className="mb-6 flex items-center gap-3">

          <div className="rounded-lg bg-amber-100 p-3">
            <Plus className="text-amber-600" size={23} />
          </div>

          <div>
            <h2 className="text-xl font-bold text-slate-800">
              Tạo mã giảm giá mới
            </h2>

            <p className="text-sm text-slate-500">
              Nhập thông tin chương trình ưu đãi
            </p>
          </div>

        </div>

        <form onSubmit={handleSubmit} className="space-y-5">

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

            {/* MÃ GIẢM GIÁ */}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Mã giảm giá *
              </label>

              <input
                name="code"
                value={form.code}
                onChange={handleChange}
                placeholder="Ví dụ: WELCOME10"
                maxLength={50}
                required
                className="w-full rounded-lg border border-slate-300 px-4 py-3 uppercase outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            {/* TÊN CHƯƠNG TRÌNH */}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Tên chương trình *
              </label>

              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Ví dụ: Ưu đãi khách hàng mới"
                required
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            {/* MÔ TẢ */}

            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Mô tả
              </label>

              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={2}
                placeholder="Mô tả chương trình giảm giá..."
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            {/* LOẠI GIẢM GIÁ */}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Loại giảm giá *
              </label>

              <select
                name="discountType"
                value={form.discountType}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 outline-none focus:border-amber-500"
              >
                <option value="Percentage">
                  Giảm theo phần trăm (%)
                </option>

                <option value="Fixed">
                  Giảm số tiền cố định (VNĐ)
                </option>
              </select>
            </div>

            {/* GIÁ TRỊ GIẢM */}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Giá trị giảm *
              </label>

              <input
                type="number"
                name="discountValue"
                value={form.discountValue}
                onChange={handleChange}
                min="0.01"
                max={form.discountType === "Percentage" ? 100 : undefined}
                step="0.01"
                required
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-amber-500"
              />
            </div>

            {/* GIẢM TỐI ĐA */}

            {form.discountType === "Percentage" && (
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Số tiền giảm tối đa (VNĐ)
                </label>

                <input
                  type="number"
                  name="maxDiscountAmount"
                  value={form.maxDiscountAmount}
                  onChange={handleChange}
                  min="0"
                  placeholder="Để trống nếu không giới hạn"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-amber-500"
                />
              </div>
            )}

            {/* ĐƠN TỐI THIỂU */}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Giá trị đơn hàng tối thiểu (VNĐ)
              </label>

              <input
                type="number"
                name="minOrderAmount"
                value={form.minOrderAmount}
                onChange={handleChange}
                min="0"
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-amber-500"
              />
            </div>

            {/* GIỚI HẠN LƯỢT DÙNG */}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Giới hạn lượt sử dụng
              </label>

              <input
                type="number"
                name="usageLimit"
                value={form.usageLimit}
                onChange={handleChange}
                min="1"
                placeholder="Để trống nếu không giới hạn"
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-amber-500"
              />
            </div>

            {/* NGÀY BẮT ĐẦU */}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Ngày bắt đầu *
              </label>

              <input
                type="datetime-local"
                name="startAt"
                value={form.startAt}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-amber-500"
              />
            </div>

            {/* NGÀY KẾT THÚC */}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Ngày kết thúc *
              </label>

              <input
                type="datetime-local"
                name="endAt"
                value={form.endAt}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-amber-500"
              />
            </div>

          </div>

          {/* TRẠNG THÁI */}

          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              name="isActive"
              checked={form.isActive}
              onChange={handleChange}
              className="h-5 w-5 accent-amber-500"
            />

            <span className="text-sm font-medium text-slate-700">
              Kích hoạt mã giảm giá ngay sau khi tạo
            </span>
          </label>

          {/* NÚT TẠO */}

          <div className="flex justify-end border-t border-slate-100 pt-5">

            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-3 font-semibold text-slate-900 transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus size={19} />

              {saving ? "Đang tạo..." : "Tạo mã giảm giá"}
            </button>

          </div>

        </form>
      </div>

      {/* DANH SÁCH MÃ GIẢM GIÁ */}

      <div className="overflow-hidden rounded-xl bg-white shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-6">

          <div>
            <h2 className="text-xl font-bold text-slate-800">
              Danh sách mã giảm giá
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Các chương trình ưu đãi đã lưu trong hệ thống
            </p>
          </div>

          <div className="relative w-full md:w-72">

            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Tìm mã hoặc tên chương trình..."
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 outline-none focus:border-amber-500"
            />

          </div>

        </div>

        <div className="overflow-x-auto">

          <table className="w-full min-w-[900px] text-left">

            <thead className="bg-slate-50 text-sm text-slate-600">
              <tr>
                <th className="px-5 py-4">Mã giảm giá</th>
                <th className="px-5 py-4">Chương trình</th>
                <th className="px-5 py-4">Mức giảm</th>
                <th className="px-5 py-4">Lượt sử dụng</th>
                <th className="px-5 py-4">Thời hạn</th>
                <th className="px-5 py-4">Trạng thái</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">

              {loading && vouchers.length === 0 && (
                <tr>
                  <td
                    colSpan="6"
                    className="px-5 py-10 text-center text-slate-500"
                  >
                    Đang tải danh sách mã giảm giá...
                  </td>
                </tr>
              )}

              {!loading && filteredVouchers.length === 0 && (
                <tr>
                  <td
                    colSpan="6"
                    className="px-5 py-10 text-center text-slate-500"
                  >
                    {search
                      ? "Không tìm thấy mã giảm giá phù hợp."
                      : "Chưa có mã giảm giá nào."}
                  </td>
                </tr>
              )}

              {filteredVouchers.map(voucher => {
                const id = getField(voucher, "id", "Id");
                const code = getField(voucher, "code", "Code") || "-";
                const name = getField(voucher, "name", "Name") || "-";

                const discountType = getField(
                  voucher,
                  "discountType",
                  "DiscountType"
                );

                const discountValue = Number(
                  getField(voucher, "discountValue", "DiscountValue") || 0
                );

                const usedCount = getField(
                  voucher,
                  "usedCount",
                  "UsedCount",
                  "usageCount",
                  "UsageCount"
                );

                const usageLimit = getField(
                  voucher,
                  "usageLimit",
                  "UsageLimit"
                );

                const isActive = getField(
                  voucher,
                  "isActive",
                  "IsActive"
                );

                const startAt = getField(
                  voucher,
                  "startAt",
                  "StartAt"
                );

                const endAt = getField(
                  voucher,
                  "endAt",
                  "EndAt"
                );

                return (
                  <tr key={id || code} className="hover:bg-slate-50">

                    <td className="px-5 py-4">
                      <span className="rounded-md bg-amber-50 px-3 py-1.5 font-bold text-amber-700">
                        {code}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-800">
                        {name}
                      </p>
                    </td>

                    <td className="px-5 py-4 font-semibold text-slate-700">
                      {discountType === "Percentage"
                        ? `${discountValue}%`
                        : formatVND(discountValue)}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {usedCount ?? 0} / {usageLimit ?? "Không giới hạn"}
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      <p>{formatDate(startAt)}</p>
                      <p className="mt-1 text-slate-400">
                        đến {formatDate(endAt)}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          isActive
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {isActive ? "Đang kích hoạt" : "Đã tắt"}
                      </span>
                    </td>

                  </tr>
                );
              })}

            </tbody>

          </table>

        </div>

        <div className="border-t border-slate-100 px-5 py-4 text-sm text-slate-500">
          Hiển thị {filteredVouchers.length} / {vouchers.length} mã giảm giá
        </div>

      </div>

    </div>
  );
}

export default AdminVouchers;
