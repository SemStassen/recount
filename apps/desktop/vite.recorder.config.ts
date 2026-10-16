import { defineConfig } from "vite-plus";

export default defineConfig({
  ssr: { noExternal: true },
  build: {
    ssr: true,
    outDir: "dist/recorder",
    target: "node22",
    rollupOptions: {
      external: ["electron"],
      input: {
        start: "src/recorder/start.ts",
      },
      output: {
        entryFileNames: "[name].js",
      },
    },
  },
});
