import interfaceViteConfig from "@recount/interface/vite.config.ts";
import electron from "vite-plugin-electron/simple";
import { defineConfig, mergeConfig } from "vite-plus";

export default defineConfig(
  mergeConfig(interfaceViteConfig, {
    base: "./",
    plugins: [
      electron({
        main: { entry: "src/dashboard/main.ts" },
        preload: { input: "src/dashboard/preload.ts" },
      }),
    ],
  })
);
