
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  // ==========================================
  // 1. PLUGINS
  // ==========================================

  plugins: [
    react(),
    tailwindcss()
  ],

  // ==========================================
  // 2. SERVER PHÁT TRIỂN
  // ==========================================

  server: {
    // Chỉ lắng nghe trên máy hiện tại.
    // Cloudflare Tunnel sẽ kết nối localhost.

    host: "127.0.0.1",

    port: 5173,

    // Nếu cổng đang bận thì báo lỗi
    // thay vì tự chuyển sang cổng khác.

    strictPort: true,

    // Cho phép hostname của Cloudflare
    // khi truy cập qua Quick Tunnel.
    //
    // Đây là allowlist hostname, không phải
    // cấu hình CORS của Backend.

    allowedHosts: [
      ".trycloudflare.com"
    ]
  },

  // ==========================================
  // 3. PREVIEW BẢN BUILD
  // ==========================================

  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true
  },

  // ==========================================
  // 4. BUILD FRONTEND
  // ==========================================

  build: {
    outDir: "dist"
  }
});
