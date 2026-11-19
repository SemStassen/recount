import path from "node:path";
import { fileURLToPath } from "node:url";

import posthog from "@posthog/rollup-plugin";
import babel from "@rolldown/plugin-babel";
import stylex from "@stylexjs/unplugin/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { Config, ConfigProvider, Effect, Option } from "effect";
import type { Plugin, PluginOption } from "vite-plus";
import { defineConfig, lazyPlugins, loadEnv } from "vite-plus";

import { routes } from "./tsr.routes.ts";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));

const makePlugins = (): Array<PluginOption> => {
  // Vitest sets exactly "true"; any other value is a build.
  const isVitest =
    Effect.runSync(
      Config.String("VITEST")
        .pipe(Config.withDefault(""))
        .parse(ConfigProvider.fromEnv())
    ) === "true";

  // oxlint-disable-next-line typescript/no-unsafe-assignment -- @stylexjs/unplugin types its Vite plugin as any.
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
    isVitest ? undefined : stylexPlugin,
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

// Uploads the source maps of a build that ships a PostHog key, so its stack traces are readable,
// and leaves the maps out of the build. Only releases get a key: Alchemy passes it through
// `define`, package:macos through the process env. Without a version, posthog-cli uses the
// git commit.
export const sourceMapUploadPlugin = (release: {
  readonly releaseName: string;
  readonly releaseVersion?: string;
}): Plugin | undefined => {
  const upload = Effect.runSync(
    Config.option(
      Config.all({
        personalApiKey: Config.NonEmptyString("POSTHOG_PERSONAL_API_KEY"),
        projectId: Config.NonEmptyString("POSTHOG_PROJECT_ID"),
        host: Config.NonEmptyString("VITE_POSTHOG_HOST"),
      })
    ).parse(
      ConfigProvider.fromEnv({ env: loadEnv("production", repositoryRoot, "") })
    )
  );

  if (Option.isNone(upload)) {
    return undefined;
  }

  // oxlint-disable-next-line typescript/no-unsafe-assignment -- Its types import rollup, which Vite+ does not install.
  const plugin: Plugin = posthog({
    ...upload.value,
    // Deploys build from the repository root, where Bun links no posthog-cli binary.
    cliBinaryPath: fileURLToPath(
      import.meta.resolve("@posthog/cli/run-posthog-cli.js")
    ),
    sourcemaps: release,
  });

  return {
    ...plugin,
    apply: (config, { command, mode }) =>
      command === "build" &&
      (config.define?.["import.meta.env.VITE_POSTHOG_KEY"] !== undefined ||
        loadEnv(mode, false).VITE_POSTHOG_KEY !== undefined),
  };
};

export default defineConfig({
  // The app env comes only from the deploy or packaging program that runs the build, never
  // from an env file Vite picks by mode: Alchemy builds every stage in production mode.
  envDir: false,
  resolve: { tsconfigPaths: true },
  publicDir: fileURLToPath(new URL("public", import.meta.url)),
  plugins: lazyPlugins(makePlugins) ?? [],
});
