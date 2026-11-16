// oxlint-disable-next-line effecttsgo/node-builtin-import -- Vite loads this config outside an Effect runtime.
import path from "node:path";
import { fileURLToPath } from "node:url";

import posthog from "@posthog/rollup-plugin";
import babel from "@rolldown/plugin-babel";
import stylex from "@stylexjs/unplugin/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import {
  Config,
  ConfigProvider,
  Effect,
  Option,
  Predicate,
  Schema,
} from "effect";
import type { Plugin, PluginOption } from "vite-plus";
import { defineConfig, lazyPlugins, loadEnv } from "vite-plus";

import { routes } from "./tsr.routes.ts";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));

/* oxlint-disable typescript/no-unsafe-assignment,  -- @stylexjs/unplugin and @posthog/rollup-plugin lack a Vite return type. */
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

// Uploads the source maps of a build that reports to PostHog, so its stack traces are readable,
// and leaves the maps out of the build. The upload settings come from .env.production, which
// every build can read, so the key the build ships decides: Alchemy passes a deploy's key through
// `define`, package:macos through the process env, and a build that is not a release gets none.
// Each app names its release, so PostHog keeps web and desktop maps apart; without a version,
// posthog-cli uses the git commit.
export const sourceMapUploadPlugin = (release: {
  readonly releaseName: string;
  readonly releaseVersion?: string;
}): Plugin | undefined => {
  const sourceMapUpload = Effect.runSync(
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

  return Option.map(
    sourceMapUpload,
    ({ personalApiKey, projectId, host }): Plugin => {
      const plugin: Plugin = posthog({
        personalApiKey,
        projectId,
        host,
        // Deploys build from the repository root, where Bun links no posthog-cli binary.
        cliBinaryPath: fileURLToPath(
          import.meta.resolve("@posthog/cli/run-posthog-cli.js")
        ),
        sourcemaps: release,
      });

      return {
        ...plugin,
        apply: (config, { command, mode }) => {
          const definedKey: unknown =
            config.define?.["import.meta.env.VITE_POSTHOG_KEY"];

          const posthogKey = Predicate.isString(definedKey)
            ? Schema.decodeSync(Schema.fromJsonString(Schema.String))(
                definedKey
              )
            : loadEnv(mode, false).VITE_POSTHOG_KEY;

          return command === "build" && Predicate.isTruthy(posthogKey);
        },
      };
    }
  ).pipe(Option.getOrUndefined);
};

export default defineConfig({
  // The app env comes only from the deploy or packaging program that runs the build, never
  // from an env file Vite picks by mode: Alchemy builds every stage in production mode.
  envDir: false,
  resolve: { tsconfigPaths: true },
  publicDir: fileURLToPath(new URL("public", import.meta.url)),
  plugins: lazyPlugins(makePlugins) ?? [],
});
