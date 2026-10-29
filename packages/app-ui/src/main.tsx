import "./index.css";
import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Spinner } from "@recount/ui/spinner";
import { Toaster, ToastProvider } from "@recount/ui/toast";
import { TooltipProvider } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { MotionConfig } from "motion/react";
import { useLayoutEffect, useState } from "react";

import { appAtomRegistry } from "./atoms/registry.ts";
import { themePreferenceAtom } from "./atoms/settings.ts";
import { RouteError } from "./components/route-fallback/route-error.tsx";
import { RouteNotFound } from "./components/route-fallback/route-not-found.tsx";
import { RoutePending } from "./components/route-fallback/route-pending.tsx";
import { AppHostProvider } from "./host/app-host.tsx";
import type { AppHost } from "./host/app-host.tsx";
import { routeTree } from "./routeTree.gen.ts";
import { authClient } from "./runtime/auth-client.ts";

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

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export function App({ host }: { readonly host: AppHost }) {
  const auth = authClient.useSession();
  // Better Auth sets isPending again on every refetch while signed out (for example on
  // window focus). Gating on it after the first load would unmount the router and reset
  // in-progress state such as the login code step.
  const [hasLoadedSession, setHasLoadedSession] = useState(false);

  if (!hasLoadedSession && !auth.isPending) {
    setHasLoadedSession(true);
  }

  return (
    <AppHostProvider host={host}>
      <RegistryContext.Provider value={appAtomRegistry}>
        <DocumentTheme />
        {hasLoadedSession ? (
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
        ) : (
          <div aria-busy="true" {...stylex.props(styles.loading)}>
            <Spinner />
            <span {...stylex.props(a11yStyles.visuallyHidden)}>
              Loading Recount
            </span>
          </div>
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
