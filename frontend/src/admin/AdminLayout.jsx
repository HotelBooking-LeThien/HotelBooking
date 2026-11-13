
import {
  NavLink,
  Outlet,
  Link,
  useNavigate
} from "react-router-dom";

import {
  LayoutDashboard,
  BedDouble,
  CalendarCheck,
  Users,
  UserRoundCog,
  ArrowLeft,
  LogOut,
  ShieldCheck,
  ShieldAlert,
  Ticket
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

// ==========================================
// MENU QUẢN LÝ HOTELBOOKING
// ==========================================

const menu = [
  {
    path: "/admin",
    label: "Dashboard",
    icon: LayoutDashboard,
    end: true,
    adminOnly: false
  },
  {
    path: "/admin/rooms",
    label: "Quản lý phòng",
    icon: BedDouble,
    adminOnly: true
  },
  {
    path: "/admin/bookings",
    label: "Quản lý đặt phòng",
    icon: CalendarCheck,
    adminOnly: false
  },
  {
    path: "/admin/vouchers",
    label: "Quản lý mã giảm giá",
    icon: Ticket,
    adminOnly: true
  },
  {
    path: "/admin/users",
    label: "Quản lý khách hàng",
    icon: Users,
    adminOnly: true
  },
  {
    path: "/admin/staff",
    label: "Quản lý nhân viên",
    icon: UserRoundCog,
    adminOnly: true
  }
];

// ==========================================
// GIAO DIỆN QUẢN LÝ CHUNG ADMIN VÀ STAFF
// ==========================================

function AdminLayout() {
  const navigate = useNavigate();

  const { user, logout } = useAuth();

  // Xác định vai trò từ tài khoản đã xác thực
  const isAdmin = user?.role === "Admin";
  const isStaff = user?.role === "Staff";

  const roleLabel = isAdmin
    ? "Quản trị viên"
    : isStaff
      ? "Nhân viên"
      : "Không xác định";

  // ========================================
  // ĐĂNG XUẤT
  // ========================================

  function handleLogout() {
    logout();
    navigate("/", { replace: true });
  }

  // ========================================
  // GIAO DIỆN
  // ========================================

  return (
    <div className="min-h-screen bg-slate-100 md:flex">

      {/* SIDEBAR */}
      <aside className="w-full bg-slate-900 text-white md:min-h-screen md:w-64 md:shrink-0">

        {/* LOGO */}
        <div className="border-b border-slate-700 p-6">
          <Link to="/">
            <h1 className="text-2xl font-bold text-amber-400">
              HotelBooking
            </h1>
          </Link>

          <p className="mt-1 text-sm text-gray-400">
            {isAdmin
              ? "Administration"
              : "Staff Workspace"}
          </p>
        </div>

        {/* MENU */}
        <nav className="flex flex-wrap gap-2 p-4 md:flex-col">
          {menu.map(item => {
            const Icon = item.icon;

            // Staff vẫn nhìn thấy menu bị giới hạn.
            // AdminOnlyGuard trong App.jsx sẽ chặn
            // nếu Staff cố truy cập các trang này.
            const restricted =
              item.adminOnly && !isAdmin;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                title={
                  restricted
                    ? "Chức năng chỉ dành cho quản trị viên"
                    : item.label
                }
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-4 py-3 transition-colors ${
                    isActive
                      ? "bg-amber-500 font-semibold text-slate-900"
                      : "text-gray-300 hover:bg-slate-800"
                  }`
                }
              >
                <Icon size={20} />

                <span className="flex-1">
                  {item.label}
                </span>

                {restricted && (
                  <ShieldAlert
                    size={16}
                    className="shrink-0 opacity-60"
                  />
                )}
              </NavLink>
            );
          })}

          {/* VỀ WEBSITE */}
          <Link
            to="/"
            className="mt-4 flex items-center gap-3 rounded-lg px-4 py-3 text-gray-300 hover:bg-slate-800"
          >
            <ArrowLeft size={20} />
            Về website
          </Link>

          {/* ĐĂNG XUẤT */}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-red-300 hover:bg-slate-800"
          >
            <LogOut size={20} />
            Đăng xuất
          </button>
        </nav>
      </aside>

      {/* NỘI DUNG BÊN PHẢI */}
      <div className="min-w-0 flex-1">

        {/* HEADER */}
        <header className="flex flex-wrap items-center justify-between gap-3 bg-white px-6 py-5 shadow-sm">

          <h2 className="text-xl font-bold text-slate-800">
            {isAdmin
              ? "Quản trị khách sạn"
              : "Khu vực làm việc nhân viên"}
          </h2>

          {/* THÔNG TIN TÀI KHOẢN */}
          <div className="flex items-center gap-3">
            <ShieldCheck
              size={20}
              className={
                isAdmin
                  ? "text-amber-600"
                  : "text-blue-600"
              }
            />

            <div className="text-right">
              <p className="text-sm font-semibold text-slate-900">
                {user?.fullName || "Người dùng"}
              </p>

              <p className="text-xs text-gray-500">
                {roleLabel}
              </p>
            </div>
          </div>
        </header>

        {/* NỘI DUNG TRANG */}
        <div className="p-5 md:p-8">
          <Outlet />
        </div>

      </div>
    </div>
  );
}

export default AdminLayout;
