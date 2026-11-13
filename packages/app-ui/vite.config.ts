// oxlint-disable-next-line effecttsgo/node-builtin-import -- Vite loads this config outside an Effect runtime.
import path from "node:path";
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
    // oxlint-disable-next-line recount/no-direct-env -- StyleX ties its CSS-update timer cleanup to an HTTP server that Vitest does not run.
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
    {
      // The app renders text only after its scripts run, so the browser would find the
      // fonts late and paint fallback fonts first. Preload them with the HTML instead.
      name: "recount:preload-fonts",
      apply: "build",
      transformIndexHtml: {
        order: "pre",
        handler: (_html, { filename }) =>
          [
            "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
            "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2",
          ].map((font) => ({
            tag: "link",
            attrs: {
              rel: "preload",
              as: "font",
              type: "font/woff2",
              crossorigin: true,
              href: path.relative(
                path.dirname(filename),
                fileURLToPath(import.meta.resolve(font))
              ),
            },
            injectTo: "head",
          })),
      },
    },
    viteReact(),
    babel({
      presets: [reactCompilerPreset()],
    }),
  ];
};

export const envDir = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig({
  envDir,
  resolve: { tsconfigPaths: true },
  publicDir: fileURLToPath(new URL("public", import.meta.url)),
  plugins: lazyPlugins(makePlugins) ?? [],
});
