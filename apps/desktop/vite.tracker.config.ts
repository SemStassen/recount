import { defineConfig } from "vite-plus";

export default defineConfig({
  build: {
    ssr: true,
    outDir: "dist/tracker",
    target: "node22",
    rollupOptions: {
      external: ["electron"],
      input: {
        main: "src/tracker/main.ts",
      },
      output: {
        entryFileNames: "[name].js",
      },
    },
  },
});
