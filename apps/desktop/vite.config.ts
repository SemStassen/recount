import interfaceViteConfig from "@recount/interface/vite.config.ts";
import electron from "vite-plugin-electron/simple";
import { defineConfig, mergeConfig } from "vite-plus";

export default defineConfig(
  mergeConfig(interfaceViteConfig, {
    root: import.meta.dirname,
    base: "./",
    plugins: [
      electron({
        main: { entry: "src/main.ts" },
        preload: {
          input: "src/desktop/preload/main.ts",
          vite: {
            build: {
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
