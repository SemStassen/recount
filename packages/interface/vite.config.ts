import babel from "@rolldown/plugin-babel";
import stylex from "@stylexjs/unplugin/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import type { PluginOption } from "vite-plus";
import { defineConfig, lazyPlugins } from "vite-plus";

const makePlugins = (): Array<PluginOption> => {
  // The StyleX Vite entrypoint currently declares its plugin return as `any`.
  // oxlint-disable-next-line typescript/no-unsafe-assignment
  const stylexPlugin: PluginOption = stylex({
    useCSSLayers: {
      before: ["reset", "base"],
      prefix: "stylex",
    },
  });

  return [
    stylexPlugin,
    devtools(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    viteReact(),
    babel({ presets: [reactCompilerPreset()] }),
  ];
};

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: lazyPlugins(makePlugins) ?? [],
});

export default config;
