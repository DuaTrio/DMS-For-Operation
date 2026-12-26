import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Server pengembangan meneruskan /api ke backend, sehingga cookie sesi tetap satu origin.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": process.env.DMS_API ?? "http://127.0.0.1:8000" },
  },
});
