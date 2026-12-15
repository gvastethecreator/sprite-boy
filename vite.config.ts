import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  loadEnv(mode, ".", "");

  return {
    server: {
      port: 20068,
      strictPort: true,
      host: "127.0.0.1",
    },
    preview: {
      port: 20069,
      strictPort: true,
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "."),
      },
    },
    build: {
      target: "es2022",
      sourcemap: false,
    },
  };
});
