
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation
} from "react-router-dom";

import {
  AuthProvider,
  useAuth
} from "./context/AuthContext";

// ==========================================
// COMPONENT WEBSITE CÔNG KHAI
// ==========================================

import Header from "./components/Header";
import Footer from "./components/Footer";

import Home from "./pages/Home";
import Rooms from "./pages/Rooms";
import RoomDetail from "./pages/RoomDetail";
import BookingLookup from "./pages/BookingLookup";

import Login from "./pages/Login";
import Register from "./pages/Register";


import Booking from "./pages/Booking";
import MyBookings from "./pages/MyBookings";

import PaymentResult from "./pages/PaymentResult";
import PaymentCancel from "./pages/PaymentCancel";


import SqlRooms from "./pages/SqlRooms";
import SqlRoomDetail from "./pages/SqlRoomDetail";

// ==========================================
// COMPONENT KHU VỰC QUẢN LÝ
// ==========================================

import AdminLayout from "./admin/AdminLayout";
import AdminGuard from "./admin/AdminGuard";
import AdminOnlyGuard from "./admin/AdminOnlyGuard";

import Dashboard from "./admin/Dashboard";
import AdminRooms from "./admin/AdminRooms";
import AdminBookings from "./admin/AdminBookings";
import AdminUsers from "./admin/AdminUsers";
import AdminStaff from "./admin/AdminStaff";
import AdminVouchers from "./admin/AdminVouchers";

// ==========================================
// 1. LAYOUT WEBSITE KHÁCH HÀNG
// ==========================================

function CustomerLayout({ children }) {
  return (
    <>
      <Header />
      {children}
      <Footer />
    </>
  );
}

// ==========================================
// 2. BẢO VỆ TRANG DÀNH CHO CUSTOMER
// ==========================================

function CustomerGuard({ children }) {
  const {
    loading,
    isAuthenticated,
    isCustomer
  } = useAuth();

  const location = useLocation();

  // Đợi xác minh JWT
  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        Đang xác minh tài khoản...
      </div>
    );
  }

  // Chưa đăng nhập -> Login
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: location.pathname
        }}
      />
    );
  }

  // Admin và Staff không sử dụng trang đặt phòng
  if (!isCustomer) {
    return (
      <Navigate
        to="/admin"
        replace
      />
    );
  }

  return children;
}

// ==========================================
// 3. APP ROUTER
// ==========================================

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>

          {/* ================================= */}
          {/* WEBSITE CÔNG KHAI */}
          {/* ================================= */}

          <Route
            path="/"
            element={
              <CustomerLayout>
                <Home />
              </CustomerLayout>
            }
          />

          <Route
            path="/rooms"
            element={
              <CustomerLayout>
                <Rooms />
              </CustomerLayout>
            }
          />

          <Route
            path="/rooms/:id"
            element={
              <CustomerLayout>
                <RoomDetail />
              </CustomerLayout>
            }
          />
          
{/* TRA CỨU ĐẶT PHÒNG - KHÔNG CẦN ĐĂNG NHẬP */}
<Route
  path="/booking-lookup"
  element={
    <CustomerLayout>
      <BookingLookup />
    </CustomerLayout>
  }
/>


          {/* ================================= */}
          {/* ĐĂNG NHẬP / ĐĂNG KÝ */}
          {/* ================================= */}

          <Route
            path="/login"
            element={
              <CustomerLayout>
                <Login />
              </CustomerLayout>
            }
          />

          <Route
            path="/register"
            element={
              <CustomerLayout>
                <Register />
              </CustomerLayout>
            }
          />

          
{/* ================================= */}
{/* ĐẶT PHÒNG CÔNG KHAI */}
{/* KHÔNG BẮT BUỘC ĐĂNG NHẬP */}
{/* ================================= */}

<Route
  path="/booking/:roomId"
  element={
    <CustomerLayout>
      <Booking />
    </CustomerLayout>
  }
/>

{/* ================================= */}
{/* THANH TOÁN ONLINE QUA PAYOS */}
{/* ================================= */}

<Route
  path="/payment-result"
  element={
    <CustomerLayout>
      <PaymentResult />
    </CustomerLayout>
  }
/>

<Route
  path="/payment-cancel"
  element={
    <CustomerLayout>
      <PaymentCancel />
    </CustomerLayout>
  }
/>



          <Route
            path="/my-bookings"
            element={
              <CustomerLayout>
                <CustomerGuard>
                  <MyBookings />
                </CustomerGuard>
              </CustomerLayout>
            }
          />

          {/* ================================= */}
          {/* TRANG PHÒNG SQL SERVER */}
          {/* ================================= */}

          <Route
            path="/rooms-sql"
            element={
              <CustomerLayout>
                <SqlRooms />
              </CustomerLayout>
            }
          />

          <Route
            path="/rooms-sql/:id"
            element={
              <CustomerLayout>
                <SqlRoomDetail />
              </CustomerLayout>
            }
          />

          {/* ================================= */}
          {/* CHUYỂN HƯỚNG ADMIN LOGIN CŨ */}
          {/* ================================= */}

          <Route
            path="/admin/login"
            element={
              <Navigate
                to="/login"
                replace
              />
            }
          />

          {/* ================================= */}
          {/* KHU VỰC QUẢN LÝ HOTELBOOKING */}
          {/* ADMIN VÀ STAFF */}
          {/* ================================= */}

          <Route
            path="/admin"
            element={
              <AdminGuard>
                <AdminLayout />
              </AdminGuard>
            }
          >

            {/* DASHBOARD: ADMIN + STAFF */}
            <Route
              index
              element={<Dashboard />}
            />

            {/* QUẢN LÝ ĐẶT PHÒNG: ADMIN + STAFF */}
            <Route
              path="bookings"
              element={<AdminBookings />}
            />

            {/* QUẢN LÝ PHÒNG: CHỈ ADMIN */}
            <Route
              path="rooms"
              element={
                <AdminOnlyGuard>
                  <AdminRooms />
                </AdminOnlyGuard>
              }
            />

            {/* QUẢN LÝ KHÁCH HÀNG: CHỈ ADMIN */}
            <Route
              path="users"
              element={
                <AdminOnlyGuard>
                  <AdminUsers />
                </AdminOnlyGuard>
              }
            />
            {/* QUẢN LÝ MÃ GIẢM GIÁ: CHỈ ADMIN */}
            <Route
              path="vouchers"
              element={
                <AdminOnlyGuard>
                  <AdminVouchers />
                </AdminOnlyGuard>
              }
            />

            {/* QUẢN LÝ NHÂN VIÊN: CHỈ ADMIN */}
            <Route
              path="staff"
              element={
                <AdminOnlyGuard>
                  <AdminStaff />
                </AdminOnlyGuard>
              }
            />

          </Route>

          {/* ================================= */}
          {/* TRANG KHÔNG TỒN TẠI */}
          {/* ================================= */}

          <Route
            path="*"
            element={
              <Navigate
                to="/"
                replace
              />
            }
          />

        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
