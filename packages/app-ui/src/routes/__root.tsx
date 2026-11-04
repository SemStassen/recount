import { useAtomValue } from "@effect/atom-react";
import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { HeadContent, Outlet, createRootRoute } from "@tanstack/react-router";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { Suspense, lazy, useEffect } from "react";

import { appAtomRegistry } from "#atoms/registry.ts";
import { sessionAtom } from "#atoms/session.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { RouteFallback } from "#components/route-fallback/route-fallback.tsx";
import { useAppHost } from "#host/app-host.tsx";
import { Analytics } from "#runtime/analytics.ts";
import { isDesktopOutdatedAtom } from "#runtime/desktop-version.ts";
import { appRuntime } from "#runtime/runtime.ts";

// React Scan hooks into React on import, so it loads before the app renders.
// oxlint-disable-next-line recount/no-direct-env -- Keep Vite's compile-time flag so production builds eliminate React Scan.
if (import.meta.env.DEV) {
  // oxlint-disable-next-line recount/no-dynamic-import -- Keep React Scan out of production bundles.
  await import("react-scan");
}

// oxlint-disable-next-line recount/no-direct-env -- Keep Vite's compile-time flag so production builds eliminate development tools.
const DeveloperTools = import.meta.env.DEV
  ? lazy(async () => {
      const module =
        // oxlint-disable-next-line recount/no-dynamic-import -- Lazy-load development-only tools.
        await import("#features/developer-tools/developer-tools.tsx");

      return { default: module.DeveloperTools };
    })
  : null;

export const Route = createRootRoute({
  // TanStack Router keeps each raw search key that this result omits. Return a rejected redirect as undefined to remove it.
  validateSearch: (search: { redirect?: unknown } & SearchSchemaInput) => ({
    redirect: Schema.decodeUnknownOption(
      Schema.String.check(Schema.isPattern(/^\/(?!\/)[^\\\s]*$/u))
    )(search.redirect).pipe(Option.getOrUndefined),
  }),
  beforeLoad: async () => ({
    auth: await appRuntime.runPromise(
      AtomRegistry.getResult(appAtomRegistry, sessionAtom)
    ),
  }),
  component: RootLayout,
});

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
