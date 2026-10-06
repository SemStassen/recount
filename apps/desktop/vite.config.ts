import interfaceViteConfig from "@recount/interface/vite.config.ts";
import electron from "vite-plugin-electron/simple";
import { defineConfig, mergeConfig } from "vite-plus";

export default defineConfig(
  mergeConfig(interfaceViteConfig, {
    root: import.meta.dirname,
    base: "./",
    build: { outDir: "dist/renderer" },
    plugins: [
      electron({
        main: {
          entry: "src/main.ts",
          vite: { build: { outDir: "dist/electron", emptyOutDir: false } },
        },
        preload: {
          input: "src/application/preload/main.ts",
          vite: {
            build: {
              outDir: "dist/electron",
              emptyOutDir: false,
              rollupOptions: {
                output: { entryFileNames: "preload.mjs" },
              },
            },
          },
        },
      }),
    ],
  })
);
