import { fileURLToPath } from "node:url";

import interfaceViteConfig, {
  sourceMapUploadPlugin,
} from "@recount/app-ui/vite.config.ts";
import electron from "vite-plugin-electron/simple";
import { defineConfig, mergeConfig } from "vite-plus";

import desktopPackage from "./package.json" with { type: "json" };

export default defineConfig(
  mergeConfig(interfaceViteConfig, {
    root: import.meta.dirname,
    base: "./",
    build: { outDir: "dist/renderer" },
    define: {
      "import.meta.env.VITE_DESKTOP_VERSION": JSON.stringify(
        desktopPackage.version
      ),
    },
    test: {
      // Main-process code runs against one modelled Electron, never the real binary.
      alias: {
        electron: fileURLToPath(
          new URL("tests/harness/electron.ts", import.meta.url)
        ),
      },
      setupFiles: ["tests/harness/setup.ts"],
      // Inline adapters so Vitest resolves their imports to the active runner.
      server: { deps: { inline: ["@effect/vitest", "vite-plus"] } },
      projects: [
        {
          extends: true,
          test: {
            name: "unit",
            include: [
              "src/**/*.test.ts",
              "tests/**/*.test.ts",
              "scripts/**/*.test.ts",
            ],
            exclude: ["**/*.process.test.ts"],
          },
        },
        {
          extends: true,
          test: {
            name: "process",
            include: ["tests/**/*.process.test.ts"],
          },
        },
      ],
    },
    plugins: [
      sourceMapUploadPlugin({
        releaseName: "recount-desktop",
        releaseVersion: desktopPackage.version,
      }),
      electron({
        main: {
          entry: "src/main/index.ts",
          vite: { build: { outDir: "dist/electron", emptyOutDir: true } },
        },
        preload: {
          input: "src/preload/main.ts",
          vite: {
            build: {
              outDir: "dist/electron",
              emptyOutDir: false,
              rolldownOptions: {
                output: { entryFileNames: "preload.cjs" },
              },
            },
          },
        },
      }),
    ],
  })
);
