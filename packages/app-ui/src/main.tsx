import "./index.css";
import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Spinner } from "@recount/ui/spinner";
import { Toaster, ToastProvider } from "@recount/ui/toast";
import { TooltipProvider } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { Effect } from "effect";
import { MotionConfig } from "motion/react";
import { useLayoutEffect } from "react";

import { appAtomRegistry } from "./atoms/registry.ts";
import { themePreferenceAtom } from "./atoms/settings.ts";
import { RouteError } from "./components/route-fallback/route-error.tsx";
import { RouteNotFound } from "./components/route-fallback/route-not-found.tsx";
import { RoutePending } from "./components/route-fallback/route-pending.tsx";
import { AppHostProvider } from "./host/app-host.tsx";
import type { AppHost } from "./host/app-host.tsx";
import { routeTree } from "./routeTree.gen.ts";
import { Analytics } from "./runtime/analytics.ts";
import { authClient } from "./runtime/auth-client.ts";
import { appRuntime } from "./runtime/runtime.ts";

const router = createRouter({
  routeTree,
  scrollRestoration: true,
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: RouteNotFound,
  defaultPendingComponent: RoutePending,
  context: {
    auth: null,
  },
});

router.subscribe("onResolved", () => {
  const route = router.state.matches.at(-1)?.fullPath;

  if (route !== undefined) {
    appRuntime.runFork(
      Analytics.pipe(Effect.flatMap((analytics) => analytics.page(route)))
    );
  }
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

interface AppProps {
  readonly host: AppHost;
}

export function App({ host }: AppProps) {
  const auth = authClient.useSession();

  return (
    <AppHostProvider host={host}>
      <RegistryContext.Provider value={appAtomRegistry}>
        <DocumentTheme />
        {auth.isPending ? (
          <div aria-busy="true" {...stylex.props(styles.loading)}>
            <Spinner />
            <span {...stylex.props(a11yStyles.visuallyHidden)}>
              Loading Recount
            </span>
          </div>
        ) : (
          <MotionConfig reducedMotion="user">
            <TooltipProvider delay={800}>
              <ToastProvider>
                <RouterProvider
                  router={router}
                  context={{
                    auth: {
                      data: auth.data,
                      error: auth.error,
                    },
                  }}
                />
                <Toaster />
              </ToastProvider>
            </TooltipProvider>
          </MotionConfig>
        )}
      </RegistryContext.Provider>
    </AppHostProvider>
  );
}

/**
 * Sets color-scheme on the document element. Every color token resolves through it, so
 * portalled popups, dialogs and toasts also follow the theme. "system" removes it, which
 * leaves the stylesheet's `light dark`. public/stored-theme.js applies the same rule
 * before first paint.
 */
function DocumentTheme() {
  const theme = useAtomValue(themePreferenceAtom);

  useLayoutEffect(() => {
    document.documentElement.style.colorScheme =
      theme === "system" ? "" : theme;
  }, [theme]);

  return null;
}

const styles = stylex.create({
  loading: {
    alignItems: "center",
    display: "flex",
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
});
