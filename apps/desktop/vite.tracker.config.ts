import { defineConfig } from "vite-plus";

export default defineConfig({
  build: {
    ssr: "src/tracker/main.ts",
    outDir: "dist-tracker",
    target: "node22",
    rollupOptions: {
      output: {
        entryFileNames: "tracker.js",
      },
    },
  },
});
