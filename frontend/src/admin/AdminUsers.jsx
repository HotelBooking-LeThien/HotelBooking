
import {
  useCallback,
  useEffect,
  useState
} from "react";

import {
  Users,
  Search,
  RefreshCw,
  CalendarCheck,
  Clock3,
  Wallet
} from "lucide-react";

import {
  getAuthToken,
  getSqlAdminUsers
} from "../services/api";

// ==========================================
// HÀM ĐỊNH DẠNG
// ==========================================

function formatMoney(value) {
  return (
    Number(value || 0).toLocaleString("vi-VN") + "đ"
  );
}

function formatDate(value) {
  if (!value) return "—";

  const [year, month, day] = value
    .slice(0, 10)
    .split("-");

  return `${day}/${month}/${year}`;
}

// ==========================================
// COMPONENT QUẢN LÝ KHÁCH HÀNG
// ==========================================

function AdminUsers() {
  const [users, setUsers] = useState([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // ========================================
  // 1. TẢI DANH SÁCH TỪ SQL SERVER
  // ========================================

  const loadUsers = useCallback(
    async (showLoading = true) => {
      const token = getAuthToken();

      if (!token) {
        setError(
          "Không tìm thấy phiên đăng nhập Admin. Vui lòng đăng nhập lại."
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
        const result = await getSqlAdminUsers(token);

        setUsers(
          Array.isArray(result) ? result : []
        );
      } catch (err) {
        setError(
          err.message ||
          "Không thể tải danh sách khách hàng."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // ========================================
  // 2. TÌM KIẾM THEO TÊN HOẶC EMAIL
  // ========================================

  const keyword = search.trim().toLowerCase();

  const filteredUsers = users.filter(user => {
    const fullName =
      (user.fullName || "").toLowerCase();

    const email =
      (user.email || "").toLowerCase();

    return (
      fullName.includes(keyword) ||
      email.includes(keyword)
    );
  });

  // ========================================
  // 3. THỐNG KÊ TỔNG QUAN
  // ========================================

  const totalCustomers = users.length;

  const totalBookings = users.reduce(
    (sum, user) =>
      sum + Number(user.totalBookings || 0),
    0
  );

  const totalPending = users.reduce(
    (sum, user) =>
      sum + Number(user.pendingBookings || 0),
    0
  );

  const totalBookingValue = users.reduce(
    (sum, user) =>
      sum + Number(user.bookingValue || 0),
    0
  );

  const summaryCards = [
    {
      title: "Tổng khách hàng",
      value: totalCustomers.toLocaleString("vi-VN"),
      icon: Users
    },
    {
      title: "Tổng đơn đặt",
      value: totalBookings.toLocaleString("vi-VN"),
      icon: CalendarCheck
    },
    {
      title: "Chờ xác nhận",
      value: totalPending.toLocaleString("vi-VN"),
      icon: Clock3
    },
    {
      title: "Giá trị đơn hợp lệ",
      value: formatMoney(totalBookingValue),
      icon: Wallet
    }
  ];

  // ========================================
  // 4. GIAO DIỆN
  // ========================================

  return (
    <div className="space-y-7">

      {/* TIÊU ĐỀ */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            Quản lý khách hàng
          </h1>

          <p className="mt-2 text-gray-500">
            Danh sách tài khoản khách hàng từ SQL Server
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadUsers(false)}
          disabled={loading || refreshing}
          className="flex items-center gap-2 rounded-lg bg-white px-4 py-3 font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={refreshing ? "animate-spin" : ""}
          />
          Làm mới
        </button>
      </div>

      {/* LỖI API */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700"
        >
          {error}
        </div>
      )}

      {/* THỐNG KÊ */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map(card => {
          const Icon = card.icon;

          return (
            <div
              key={card.title}
              className="rounded-xl bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-500">
                  {card.title}
                </p>

                <Icon
                  size={22}
                  className="text-amber-600"
                />
              </div>

              <p className="mt-4 text-2xl font-bold text-slate-900">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* TÌM KIẾM */}
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <label
          htmlFor="customer-search"
          className="mb-2 block text-sm font-medium text-gray-700"
        >
          Tìm kiếm khách hàng
        </label>

        <div className="relative">
          <Search
            size={19}
            className="absolute left-3 top-3.5 text-gray-400"
          />

          <input
            id="customer-search"
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Nhập họ tên hoặc email..."
            className="w-full rounded-lg border border-gray-300 py-3 pl-11 pr-4 outline-none focus:border-amber-500"
          />
        </div>

        <p className="mt-3 text-sm text-gray-500">
          Hiển thị {filteredUsers.length} / {users.length} khách hàng
        </p>
      </div>

      {/* BẢNG KHÁCH HÀNG */}
      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        {loading ? (
          <div className="p-12 text-center text-gray-500">
            <RefreshCw
              size={32}
              className="mx-auto mb-4 animate-spin text-amber-600"
            />

            Đang tải danh sách khách hàng...
          </div>
        ) : (
          <>
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-4">Mã KH</th>
                  <th className="p-4">Họ tên</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Ngày đăng ký</th>
                  <th className="p-4">Tổng đơn</th>
                  <th className="p-4">Chờ xác nhận</th>
                  <th className="p-4">Giá trị đơn hợp lệ</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map(user => (
                  <tr
                    key={user.id}
                    className="border-t hover:bg-slate-50"
                  >
                    <td className="p-4 font-semibold">
                      #{user.id}
                    </td>

                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 font-bold text-amber-700">
                          {(user.fullName || "?")
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <span className="font-medium text-slate-900">
                          {user.fullName}
                        </span>
                      </div>
                    </td>

                    <td className="p-4 text-gray-600">
                      {user.email}
                    </td>

                    <td className="p-4">
                      {formatDate(user.createdAt)}
                    </td>

                    <td className="p-4">
                      <span className="rounded-lg bg-blue-50 px-3 py-1 font-semibold text-blue-700">
                        {user.totalBookings}
                      </span>
                    </td>

                    <td className="p-4">
                      <span className="rounded-lg bg-yellow-50 px-3 py-1 font-semibold text-yellow-800">
                        {user.pendingBookings}
                      </span>
                    </td>

                    <td className="p-4 font-semibold text-emerald-700">
                      {formatMoney(user.bookingValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredUsers.length === 0 && !error && (
              <div className="p-10 text-center text-gray-500">
                <Users
                  size={40}
                  className="mx-auto mb-3 opacity-50"
                />

                {users.length === 0
                  ? "Chưa có khách hàng nào."
                  : "Không tìm thấy khách hàng phù hợp."}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default AdminUsers;
