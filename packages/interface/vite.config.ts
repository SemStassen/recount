import { fileURLToPath } from "node:url";

import babel from "@rolldown/plugin-babel";
import stylex from "@stylexjs/unplugin/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import type { PluginOption } from "vite-plus";
import { defineConfig, lazyPlugins } from "vite-plus";

/* oxlint-disable typescript/no-unsafe-assignment,  -- @stylexjs/unplugin lacks a Vite return type. */
const makePlugins = (): Array<PluginOption> => {
  const stylexPlugin: PluginOption = stylex({
    useCSSLayers: {
      before: ["reset", "base"],
      prefix: "stylex",
    },
  });

  return [
    // StyleX ties its CSS-update timer cleanup to an HTTP server that Vitest does not run.
    process.env.VITEST === "true" ? undefined : stylexPlugin,
    devtools(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      addExtensions: true,
      routesDirectory: fileURLToPath(new URL("src/routes", import.meta.url)),
      generatedRouteTree: fileURLToPath(
        new URL("src/routeTree.gen.ts", import.meta.url)
      ),
    }),
    viteReact(),
    babel({ presets: [reactCompilerPreset()] }),
  ];
};

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: lazyPlugins(makePlugins) ?? [],
});
