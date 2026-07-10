import babel from "@rolldown/plugin-babel";
import stylex from "@stylexjs/unplugin";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import type { PluginOption } from "vite-plus";
import { defineConfig, lazyPlugins } from "vite-plus";

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins:
    lazyPlugins(() => [
      stylex.vite({
        useCSSLayers: {
          before: ["reset", "base"],
          prefix: "stylex",
        },
        runtimeInjection: false,
        include: ["./src/**/*.{ts,tsx}", "../ui/src/**/*.{ts,tsx}"],
      }),
      devtools(),
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
      }),
      viteReact(),
      babel({ presets: [reactCompilerPreset()] }),
    ]) ?? [],
});

export default config;
