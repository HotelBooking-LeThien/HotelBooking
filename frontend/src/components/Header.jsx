
import {
  Link,
  NavLink,
  useNavigate
} from "react-router-dom";


import {
  Hotel,
  UserRound,
  LogOut,
  LayoutDashboard,
  LogIn,
  UserPlus,
  Search
} from "lucide-react";


import { useAuth } from "../context/AuthContext";

// ==========================================
// HEADER WEBSITE HOTELBOOKING
// ADMIN - STAFF - CUSTOMER
// ==========================================

function Header() {
  const {
    user,
    logout,
    loading,
    isCustomer
  } = useAuth();

  const navigate = useNavigate();

  // Xác định vai trò từ tài khoản đã xác thực
  const isAdmin = user?.role === "Admin";
  const isStaff = user?.role === "Staff";
  const isManagement = isAdmin || isStaff;

  const roleLabel = isAdmin
    ? "Quản trị viên"
    : isStaff
      ? "Nhân viên"
      : isCustomer
        ? "Khách hàng"
        : "Người dùng";

  // ========================================
  // STYLE MENU
  // ========================================

  const navClass = ({ isActive }) =>
    isActive
      ? "font-semibold text-amber-600"
      : "text-gray-700 hover:text-amber-600";

  // ========================================
  // ĐĂNG XUẤT
  // ========================================

  function handleLogout() {
    logout();

    navigate("/", {
      replace: true
    });
  }

  // ========================================
  // GIAO DIỆN HEADER
  // ========================================

  return (
    <header className="sticky top-0 z-50 bg-white shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">

        {/* ================================= */}
        {/* LOGO HOTELBOOKING */}
        {/* ================================= */}

        <Link
          to="/"
          className="flex items-center gap-2"
        >
          <Hotel
            size={30}
            className="text-amber-600"
          />

          <span className="text-2xl font-bold text-slate-900">
            HotelBooking
          </span>
        </Link>

        {/* ================================= */}
        {/* MENU ĐIỀU HƯỚNG */}
        {/* ================================= */}

        <nav className="flex flex-wrap items-center gap-5">

          <NavLink
            to="/"
            end
            className={navClass}
          >
            Trang chủ
          </NavLink>

          {/* Danh sách phòng chính từ SQL Server */}
          <NavLink
            to="/rooms"
            className={navClass}
          >
            Phòng nghỉ
          </NavLink>

          
{/* TRA CỨU ĐẶT PHÒNG - KHÔNG CẦN ĐĂNG NHẬP */}
<NavLink
  to="/booking-lookup"
  className={({ isActive }) =>
    `flex items-center gap-2 ${
      isActive
        ? "font-semibold text-amber-600"
        : "text-gray-700 hover:text-amber-600"
    }`
  }
>
  <Search size={18} />
  Tra cứu đặt phòng
</NavLink>


          {/* CUSTOMER: ĐƠN CỦA TÔI */}
          {!loading && isCustomer && (
            <NavLink
              to="/my-bookings"
              className={navClass}
            >
              Đơn của tôi
            </NavLink>
          )}

          {/* ADMIN / STAFF: KHU VỰC QUẢN LÝ */}
          {!loading && isManagement && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `flex items-center gap-2 font-semibold ${
                  isActive
                    ? "text-amber-600"
                    : "text-blue-700 hover:text-blue-900"
                }`
              }
            >
              <LayoutDashboard size={18} />

              {isAdmin
                ? "Quản trị hệ thống"
                : "Khu vực nhân viên"}
            </NavLink>
          )}

        </nav>

        {/* ================================= */}
        {/* TRẠNG THÁI ĐĂNG NHẬP */}
        {/* ================================= */}

        {loading ? (
          <span className="text-sm text-gray-500">
            Đang kiểm tra tài khoản...
          </span>
        ) : user ? (

          // =================================
          // ĐÃ ĐĂNG NHẬP
          // =================================

          <div className="flex flex-wrap items-center gap-3">

            {/* THÔNG TIN TÀI KHOẢN */}
            <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2">

              <UserRound
                size={19}
                className="text-slate-700"
              />

              <div className="flex flex-col">

                <span className="text-sm font-semibold text-slate-900">
                  {user.fullName ||
                    user.name ||
                    user.email ||
                    "Người dùng"}
                </span>

                <span className="text-xs text-gray-500">
                  {roleLabel}
                </span>

              </div>
            </div>

            {/* NÚT DASHBOARD CHO ADMIN / STAFF */}
            {isManagement && (
              <Link
                to="/admin"
                className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-900 hover:bg-amber-400"
              >
                <LayoutDashboard size={18} />

                Dashboard
              </Link>
            )}

            {/* NÚT ĐĂNG XUẤT */}
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-white hover:bg-slate-800"
            >
              <LogOut size={17} />

              Đăng xuất
            </button>

          </div>

        ) : (

          // =================================
          // CHƯA ĐĂNG NHẬP
          // =================================

          <div className="flex flex-wrap gap-3">

            <Link
              to="/login"
              className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 hover:bg-gray-50"
            >
              <LogIn size={17} />

              Đăng nhập
            </Link>

            <Link
              to="/register"
              className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 font-semibold hover:bg-amber-400"
            >
              <UserPlus size={17} />

              Đăng ký
            </Link>

          </div>
        )}

      </div>
    </header>
  );
}

export default Header;
