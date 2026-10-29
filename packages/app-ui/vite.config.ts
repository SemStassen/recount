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
    // Color tokens follow color-scheme through light-dark(). These browsers support it
    // natively. For older browsers, Lightning CSS polyfills it from the OS setting only,
    // which ignores a chosen theme. Versions are encoded as major * 2^16 + minor * 2^8.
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
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: { tsconfigPaths: true },
  publicDir: fileURLToPath(new URL("public", import.meta.url)),
  plugins: lazyPlugins(makePlugins) ?? [],
});
