import { fileURLToPath } from "node:url";

import stylex from "@stylexjs/unplugin/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: { tsconfigPaths: true },
  plugins: [
    stylex({
      lightningcssOptions: {
        targets: {
          chrome: 123 * 2 ** 16,
          edge: 123 * 2 ** 16,
          firefox: 120 * 2 ** 16,
          safari: 17 * 2 ** 16 + 5 * 2 ** 8,
        },
      },
      useCSSLayers: {
        before: ["reset", "base"],
        prefix: "stylex",
      },
    }),
    tanstackStart({ prerender: { enabled: true } }),
    viteReact(),
  ],
});
