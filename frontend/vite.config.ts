// m17_1: Vite + React + Tailwind v4. Dev server on 127.0.0.1:5173 proxies /api to the API service (port 8000), so the
// app always calls /api (and /lab-api, m17_2, port 8700) on its own origin (as behind nginx and the Cloudflare Pages Function).
import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  server: { host: "127.0.0.1", port: 5173, proxy: { "/api": "http://127.0.0.1:8000", "/lab-api": "http://127.0.0.1:8700" } },
  test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"], setupFiles: ["src/test/setup.ts"] },
});
