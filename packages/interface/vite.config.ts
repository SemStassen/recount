import babel from "@rolldown/plugin-babel";
import stylex from "@stylexjs/unplugin";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins:
    lazyPlugins(() => [
      devtools(),
      tanstackStart(),
      stylex.vite({
        useCSSLayers: true,
      }),
      viteReact(),
      babel({ presets: [reactCompilerPreset()] }),
    ]) ?? [],
});

export default config;
