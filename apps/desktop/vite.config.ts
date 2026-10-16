import interfaceViteConfig from "@recount/app-ui/vite.config.ts";
import electron from "vite-plugin-electron/simple";
import { defineConfig, mergeConfig } from "vite-plus";

export default defineConfig(
  mergeConfig(interfaceViteConfig, {
    root: import.meta.dirname,
    base: "./",
    build: { outDir: "dist/renderer" },
    test: {
      include: [
        "src/**/*.test.ts",
        "tests/**/*.test.ts",
        "scripts/**/*.test.ts",
      ],
      // Bun creates a separate peer context for desktop's TypeScript 5 tooling.
      // Inline adapters so Vitest resolves their imports to the active runner.
      server: { deps: { inline: ["@effect/vitest", "vite-plus"] } },
    },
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
