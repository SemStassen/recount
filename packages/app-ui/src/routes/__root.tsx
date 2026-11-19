import { useAtomValue } from "@effect/atom-react";
import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { HeadContent, Outlet, createRootRoute } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { Suspense, lazy, useEffect } from "react";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { sessionAtom } from "#atoms/session.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { RouteFallback } from "#components/route-fallback/route-fallback.tsx";
import { useAppHost } from "#host/app-host.tsx";
import { Analytics } from "#runtime/analytics.ts";
import { isDesktopOutdatedAtom } from "#runtime/is-desktop-outdated-atom.ts";
import { appRuntime } from "#runtime/runtime.ts";

// Local development and pull request previews get the developer tools. Vite replaces both flags at
// build time, so production builds eliminate them.
const hasDeveloperTools =
  // oxlint-disable-next-line recount/no-direct-env -- Vite replaces VITE_DEVELOPER_TOOLS at build time, so production builds eliminate the tools.
  import.meta.env.DEV || import.meta.env.VITE_DEVELOPER_TOOLS === "true";

// React Scan hooks into React on import, so it loads before the app renders.
if (hasDeveloperTools) {
  // oxlint-disable-next-line recount/no-dynamic-import -- Keep React Scan out of production bundles.
  await import("react-scan");
}

const styles = stylex.create({
  content: {
    display: "flex",
    flexDirection: "column",
    scrollbarColor: `${$color.borderStrong} transparent`,
    scrollbarWidth: "thin",
    height: "100%",
    width: "100%",
  },
});

const DeveloperTools = hasDeveloperTools
  ? lazy(async () => {
      const module =
        // oxlint-disable-next-line recount/no-dynamic-import -- Lazy-load the developer tools.
        await import("#features/developer-tools/developer-tools.tsx");

      return { default: module.DeveloperTools };
    })
  : null;

function RootLayout() {
  const userId = Route.useRouteContext({ select: ({ auth }) => auth?.user.id });
  const host = useAppHost();
  const isDesktopOutdated = useAtomValue(isDesktopOutdatedAtom);

  useEffect(() => {
    if (userId !== undefined) {
      appRuntime.runFork(
        Analytics.pipe(
          Effect.flatMap((analytics) =>
            analytics.identify({ id: userId, platform: host.platform })
          )
        )
      );
    }
  }, [userId, host]);

  return (
    <>
      <HeadContent />
      <div {...stylex.props(styles.content)}>
        {isDesktopOutdated ? (
          <RouteFallback>
            <AppEmptyState
              title="Update Recount"
              description="This version is out of date. Quit and reopen Recount to update."
            />
          </RouteFallback>
        ) : (
          <Outlet />
        )}
        {DeveloperTools && (
          <Suspense fallback={null}>
            <DeveloperTools />
          </Suspense>
        )}
      </div>
    </>
  );
}

export const Route = createRootRoute({
  validateSearch: (search: { redirect?: unknown }): { redirect?: string } =>
    Schema.decodeUnknownOption(
      Schema.String.check(Schema.isPattern(/^\/(?!\/)[^\\\s]*$/u))
    )(search.redirect).pipe(
      Option.match({
        onNone: () => ({}),
        onSome: (redirect) => ({ redirect }),
      })
    ),
  beforeLoad: async () => ({
    auth: await appRuntime.runPromise(
      AtomRegistry.getResult(appAtomRegistry, sessionAtom)
    ),
  }),
  component: RootLayout,
});
