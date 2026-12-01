import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Reachable from the phone on the same Wi-Fi during development.
  server: { host: true, port: 5173 },
});
