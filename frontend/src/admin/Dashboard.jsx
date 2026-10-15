
import {
  useCallback,
  useEffect,
  useState
} from "react";

import {
  BedDouble,
  Users,
  CalendarCheck,
  Clock,
  Wallet,
  RefreshCw
} from "lucide-react";

import {
  getAuthToken,
  getSqlDashboardStats
} from "../services/api";

import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend
} from "recharts";

// ==========================================
// TRẠNG THÁI ĐƠN
// ==========================================

const statusLabels = {
  Pending: "Chờ xác nhận",
  Confirmed: "Đã xác nhận",
  CheckedIn: "Đã nhận phòng",
  CheckedOut: "Đã trả phòng",
  Cancelled: "Đã hủy"
};

const chartConfig = [
  {
    key: "pendingBookings",
    name: "Chờ xác nhận",
    color: "#f59e0b"
  },
  {
    key: "confirmedBookings",
    name: "Đã xác nhận",
    color: "#3b82f6"
  },
  {
    key: "checkedInBookings",
    name: "Đã nhận phòng",
    color: "#10b981"
  },
  {
    key: "checkedOutBookings",
    name: "Đã trả phòng",
    color: "#64748b"
  },
  {
    key: "cancelledBookings",
    name: "Đã hủy",
    color: "#ef4444"
  }
];

// ==========================================
// FORMAT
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
// DASHBOARD
// ==========================================

function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // ========================================
  // 1. LẤY THỐNG KÊ TỪ SQL SERVER
  // ========================================

  const loadStats = useCallback(
    async (showLoading = true) => {
      const token = getAuthToken();

      if (!token) {
        setError(
          "Không tìm thấy phiên đăng nhập Admin."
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
        const result =
          await getSqlDashboardStats(token);

        setStats(result);
      } catch (err) {
        setError(
          err.message ||
          "Không thể tải dữ liệu Dashboard."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // ========================================
  // 2. TRẠNG THÁI ĐANG TẢI
  // ========================================

  if (loading) {
    return (
      <div className="rounded-xl bg-white p-12 text-center shadow-sm">
        <RefreshCw
          size={32}
          className="mx-auto mb-4 animate-spin text-amber-600"
        />

        <p className="text-gray-500">
          Đang tải thống kê từ SQL Server...
        </p>
      </div>
    );
  }

  // ========================================
  // 3. CHƯA TẢI ĐƯỢC DỮ LIỆU
  // ========================================

  if (!stats) {
    return (
      <div className="rounded-xl bg-white p-8">
        <h1 className="text-2xl font-bold">
          Không thể tải Dashboard
        </h1>

        <p className="mt-3 text-red-600">
          {error}
        </p>

        <button
          onClick={() => loadStats()}
          className="mt-5 rounded-lg bg-amber-500 px-5 py-3 font-semibold"
        >
          Thử lại
        </button>
      </div>
    );
  }

  // ========================================
  // 4. CẤU HÌNH THẺ THỐNG KÊ
  // ========================================

  const cards = [
    {
      title: "Tổng số phòng",
      value: stats.totalRooms,
      icon: BedDouble,
      description:
        `${stats.totalRoomTypes} loại phòng`
    },
    {
      title: "Khách hàng",
      value: stats.totalUsers,
      icon: Users,
      description: "Tài khoản Customer"
    },
    {
      title: "Tổng đơn đặt",
      value: stats.totalBookings,
      icon: CalendarCheck,
      description: "Tất cả trạng thái"
    },
    {
      title: "Chờ xác nhận",
      value: stats.pendingBookings,
      icon: Clock,
      description: "Đơn cần xử lý"
    }
  ];

  // ========================================
  // 5. DỮ LIỆU BIỂU ĐỒ
  // ========================================

  const chartData = chartConfig.map(item => ({
    name: item.name,
    value: Number(stats[item.key] || 0),
    color: item.color
  }));

  const recentBookings =
    stats.recentBookings || [];

  const hasChartData =
    chartData.some(item => item.value > 0);

  // ========================================
  // 6. GIAO DIỆN
  // ========================================

  return (
    <div className="space-y-8">

      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            Dashboard
          </h1>

          <p className="mt-2 text-gray-500">
            Tổng quan hoạt động khách sạn từ SQL Server
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadStats(false)}
          disabled={refreshing}
          className="flex items-center gap-2 rounded-lg bg-white px-4 py-3 font-medium shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={
              refreshing ? "animate-spin" : ""
            }
          />
          Làm mới
        </button>
      </div>

      {/* LỖI LÀM MỚI */}
      {error && (
        <div
          role="alert"
          className="rounded-lg bg-red-50 p-4 text-red-700"
        >
          {error}
        </div>
      )}

      {/* THẺ THỐNG KÊ */}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(card => {
          const Icon = card.icon;

          return (
            <div
              key={card.title}
              className="rounded-xl bg-white p-6 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-gray-500">
                  {card.title}
                </span>

                <Icon
                  className="text-amber-600"
                  size={24}
                />
              </div>

              <p className="mt-5 text-3xl font-bold">
                {Number(card.value).toLocaleString("vi-VN")}
              </p>

              <p className="mt-2 text-sm text-gray-400">
                {card.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* GIÁ TRỊ ĐƠN VÀ BIỂU ĐỒ */}
      <div className="grid gap-6 lg:grid-cols-2">

        {/* GIÁ TRỊ ĐƠN */}
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <Wallet className="text-amber-600" />

            <h2 className="text-lg font-semibold">
              Giá trị đơn hợp lệ
            </h2>
          </div>

          <p className="mt-8 text-3xl font-bold text-emerald-600">
            {formatMoney(stats.bookingValue)}
          </p>

          <p className="mt-3 text-sm text-gray-500">
            Tổng giá trị đơn đã xác nhận,
            đã nhận phòng hoặc đã trả phòng.
            Chưa phải doanh thu thanh toán thực tế.
          </p>

          <div className="mt-6 border-t pt-5">
            <p className="text-sm text-gray-500">
              Phòng vật lý đang bảo trì:
              {" "}
              <strong>
                {stats.maintenanceRooms}
              </strong>
            </p>

            <p className="mt-2 text-sm text-gray-500">
              Phòng có trạng thái Available:
              {" "}
              <strong>
                {stats.availableRooms}
              </strong>
            </p>
          </div>
        </div>

        {/* BIỂU ĐỒ */}
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">
            Trạng thái đơn đặt phòng
          </h2>

          {!hasChartData ? (
            <p className="mt-12 text-center text-gray-500">
              Chưa có dữ liệu đặt phòng.
            </p>
          ) : (
            <div className="mt-4 h-72">
              <ResponsiveContainer
                width="100%"
                height="100%"
              >
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    outerRadius={80}
                    label={entry =>
                      entry.value > 0
                        ? entry.value
                        : ""
                    }
                  >
                    {chartData.map(item => (
                      <Cell
                        key={item.name}
                        fill={item.color}
                      />
                    ))}
                  </Pie>

                  <Tooltip />

                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* DANH SÁCH ĐƠN GẦN ĐÂY */}
      <div className="rounded-xl bg-white p-6 shadow-sm">
        <h2 className="mb-5 text-xl font-bold">
          Đơn đặt phòng gần đây
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-3">Mã đơn</th>
                <th className="p-3">Khách hàng</th>
                <th className="p-3">Loại phòng</th>
                <th className="p-3">Ngày nhận</th>
                <th className="p-3">Tổng tiền</th>
                <th className="p-3">Trạng thái</th>
              </tr>
            </thead>

            <tbody>
              {recentBookings.map(booking => (
                <tr
                  key={booking.id}
                  className="border-b"
                >
                  <td className="p-3 font-semibold">
                    #{booking.id}
                  </td>

                  <td className="p-3">
                    {booking.customerName}
                  </td>

                  <td className="p-3">
                    {booking.roomTypeName}

                    {booking.roomNumber && (
                      <p className="mt-1 text-xs text-gray-500">
                        Phòng {booking.roomNumber}
                      </p>
                    )}
                  </td>

                  <td className="p-3">
                    {formatDate(booking.checkIn)}
                  </td>

                  <td className="p-3 font-semibold">
                    {formatMoney(booking.totalAmount)}
                  </td>

                  <td className="p-3">
                    {statusLabels[booking.status] ||
                      booking.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {recentBookings.length === 0 && (
            <p className="p-5 text-center text-gray-500">
              Chưa có đơn đặt phòng.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
