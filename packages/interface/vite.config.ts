import { fileURLToPath } from "node:url";

import babel from "@rolldown/plugin-babel";
import stylex from "@stylexjs/unplugin/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import type { PluginOption } from "vite-plus";
import { defineConfig, lazyPlugins } from "vite-plus";

import { routes } from "./tsr.routes.ts";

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
    // oxlint-disable-next-line recount/no-direct-env
    process.env.VITEST === "true" ? undefined : stylexPlugin,
    devtools(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      addExtensions: true,
      routesDirectory: `${import.meta.dirname}/src/routes`,
      virtualRouteConfig: routes,
      generatedRouteTree: `${import.meta.dirname}/src/routeTree.gen.ts`,
    }),
    viteReact(),
    babel({
      presets: [reactCompilerPreset()],
    }),
  ];
};

export default defineConfig({
  envDir: fileURLToPath(new URL("../../", import.meta.url)),
  resolve: { tsconfigPaths: true },
  plugins: lazyPlugins(makePlugins) ?? [],
});
