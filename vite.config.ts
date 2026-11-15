import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/app/",
  build: {
    outDir: resolve(process.cwd(), "wwwroot/app"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        landing: resolve(process.cwd(), "src/landing.tsx"),
        scanner: resolve(process.cwd(), "src/scanner.tsx"),
        admin: resolve(process.cwd(), "src/admin.tsx"),
        login: resolve(process.cwd(), "src/login.tsx"),
        staff: resolve(process.cwd(), "src/staff.tsx"),
        member: resolve(process.cwd(), "src/member.tsx")
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "[name].js",
        assetFileNames: "[name][extname]",
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("@vladmandic") || id.includes("@tensorflow")) return "face-vendor";
          if (id.includes("recharts") || id.includes("d3-")) return "charts-vendor";
          if (id.includes("framer-motion") || id.includes("motion-dom") || id.includes("motion-utils")) return "motion-vendor";
          if (id.includes("lucide-react")) return "icons-vendor";
          if (id.includes("react-dom") || id.includes("/react/") || id.includes("scheduler")) return "react-vendor";
          return undefined;
        }
      }
    }
  }
});
