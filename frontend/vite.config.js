import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    sourcemap: false,            // do not publish readable source on the live site
    chunkSizeWarningLimit: 700,
    cssMinify: true,
    rollupOptions: { output: { manualChunks: { react: ["react", "react-dom"] } } },
  },
});
