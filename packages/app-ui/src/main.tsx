import "./index.css";
import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Spinner } from "@recount/ui/spinner";
import { Toaster, ToastProvider } from "@recount/ui/toast";
import { darkTheme, $color } from "@recount/ui/tokens.stylex";
import { TooltipProvider } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { Atom } from "effect/reactivity";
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

const systemPrefersDarkAtom = Atom.make((get) => {
  const query = window.matchMedia("(prefers-color-scheme: dark)");

  const onChange = (event: MediaQueryListEvent) => {
    get.setSelf(event.matches);
  };

  query.addEventListener("change", onChange);
  get.addFinalizer(() => {
    query.removeEventListener("change", onChange);
  });

  return query.matches;
});

const isDarkThemeAtom = Atom.make((get) => {
  const preference = get(themePreferenceAtom);

  return preference === "system"
    ? get(systemPrefersDarkAtom)
    : preference === "dark";
});

/**
 * Themes the document element, not a wrapper, so portalled popups, dialogs, and toasts
 * share the theme, and native controls and scrollbars follow it through color-scheme.
 */
function DocumentTheme() {
  const isDark = useAtomValue(isDarkThemeAtom);

  useLayoutEffect(() => {
    const { className = "" } = stylex.props(
      styles.document,
      isDark && [darkTheme, styles.darkDocument]
    );

    document.documentElement.className = className;
  }, [isDark]);

  return null;
}

const styles = stylex.create({
  document: {
    backgroundColor: $color.background,
    color: $color.foreground,
    colorScheme: "light",
  },
  darkDocument: {
    colorScheme: "dark",
  },
  loading: {
    alignItems: "center",
    display: "flex",
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
});
