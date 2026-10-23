import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import babel from "@rolldown/plugin-babel";
import stylex from "@stylexjs/unplugin/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import type { PluginOption } from "vite-plus";
import { defineConfig, lazyPlugins } from "vite-plus";

import { routes } from "./tsr.routes.ts";

/**
 * Applies a stored light or dark choice before first paint, so the page never shows the
 * other scheme while the app loads. It reads what `settingsAtom` (src/atoms/settings.ts)
 * stores, so the key and values must stay in step with it.
 */
/* oxlint-disable typescript/no-unsafe-assignment -- It runs before any module loads, so the stored JSON can't go through Schema. */
function applyStoredTheme() {
  const { theme } = JSON.parse(
    localStorage.getItem("recount.settings") ?? "{}"
  );

  if (theme === "light" || theme === "dark") {
    document.documentElement.style.colorScheme = theme;
  }
}
/* oxlint-enable typescript/no-unsafe-assignment */

/**
 * Color tokens follow the color-scheme property through light-dark(), which these
 * browsers support natively. For older ones Lightning CSS polyfills it from the OS setting
 * alone, which ignores a chosen theme. StyleX lowers its CSS in its own Lightning CSS
 * pass, which encodes a version as major * 2^16 + minor * 2^8.
 */
const cssTarget = ["chrome123", "edge123", "firefox120", "safari17.5"];

const stylexCssTargets = {
  chrome: 123 * 2 ** 16,
  edge: 123 * 2 ** 16,
  firefox: 120 * 2 ** 16,
  safari: 17 * 2 ** 16 + 5 * 2 ** 8,
};

const storedThemeScript = `(${applyStoredTheme.toString()})();`;

/* oxlint-disable typescript/no-unsafe-assignment,  -- @stylexjs/unplugin lacks a Vite return type. */
const makePlugins = (): Array<PluginOption> => {
  const stylexPlugin: PluginOption = stylex({
    lightningcssOptions: { targets: stylexCssTargets },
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
    {
      name: "recount:stored-theme",
      transformIndexHtml: {
        order: "pre",
        // A Content-Security-Policy allows the inline script through its hash.
        handler: (html) => ({
          html: html.replace(
            "%STORED_THEME_SCRIPT_HASH%",
            `'sha256-${createHash("sha256").update(storedThemeScript).digest("base64")}'`
          ),
          tags: [
            {
              tag: "script",
              children: storedThemeScript,
              injectTo: "head-prepend",
            },
          ],
        }),
      },
    },
    babel({
      presets: [reactCompilerPreset()],
    }),
  ];
};

export default defineConfig({
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: { tsconfigPaths: true },
  build: { cssTarget },
  plugins: lazyPlugins(makePlugins) ?? [],
});
