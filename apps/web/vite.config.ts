import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 600 },
  server: {
    // `netlify dev` serves functions on 8888; plain `vite` just gets the fallback planner.
    proxy: { "/api": { target: "http://localhost:8888", changeOrigin: true } },
  },
});
