import { defineConfig } from "vite-plus";

export default defineConfig({
  build: {
    ssr: "src/main.ts",
    outDir: "dist",
    target: "node22",
    rollupOptions: {
      output: {
        entryFileNames: "tracker.js",
      },
    },
  },
});
