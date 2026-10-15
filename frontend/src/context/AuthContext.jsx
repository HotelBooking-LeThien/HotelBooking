
import {
  createContext,
  useContext,
  useEffect,
  useState
} from "react";

import {
  getAuthToken,
  saveAuthToken,
  clearAuthToken,
  loginAccount,
  registerAccount,
  getCurrentUser
} from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // =========================================
  // 1. KHÔI PHỤC PHIÊN ĐĂNG NHẬP
  // =========================================
  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const token = getAuthToken();

      if (!token) {
        if (active) setLoading(false);
        return;
      }

      try {
        const profile = await getCurrentUser(token);

        if (active) {
          setUser(profile);
        }
      } catch (error) {
        if (!active) return;

        // Token hết hạn hoặc không có quyền
        if (error.status === 401 ||
            error.status === 403) {
          clearAuthToken();
        } else {
          console.error(
            "Không thể khôi phục phiên đăng nhập:",
            error.message
          );
        }

        setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    restoreSession();

    return () => {
      active = false;
    };
  }, []);

  // =========================================
  // 2. ĐĂNG NHẬP CHUNG ADMIN VÀ CUSTOMER
  // =========================================
  async function login(data) {
    const result = await loginAccount(
      data.email,
      data.password
    );

    if (!result.accessToken || !result.user) {
      throw new Error(
        "Backend không trả về thông tin đăng nhập hợp lệ."
      );
    }

    saveAuthToken(result.accessToken);
    setUser(result.user);

    return result.user;
  }

  // =========================================
  // 3. ĐĂNG KÝ TÀI KHOẢN CUSTOMER
  // =========================================
  async function register(data) {
    const result = await registerAccount({
      fullName: data.fullName,
      email: data.email,
      password: data.password,
      confirmPassword: data.confirmPassword
    });

    // Đăng ký thành công nhưng chưa tự đăng nhập.
    // Người dùng cần đăng nhập bằng mật khẩu vừa tạo.
    return result;
  }

  // =========================================
  // 4. ĐĂNG XUẤT
  // =========================================
  function logout() {
    clearAuthToken();
    setUser(null);
  }

  // =========================================
  // 5. XÁC ĐỊNH QUYỀN
  // =========================================
  const isAdmin = user?.role === "Admin";
  const isCustomer = user?.role === "Customer";
  const isAuthenticated = Boolean(user);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        isAdmin,
        isCustomer,
        isAuthenticated
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth phải nằm trong AuthProvider"
    );
  }

  return context;
}
