import "./index.css";
import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { Toaster, ToastProvider } from "@recount/ui/toast";
import { TooltipProvider } from "@recount/ui/tooltip";
import { RouterProvider, createRouter } from "@tanstack/react-router";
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

const router = createRouter({
  routeTree,
  scrollRestoration: true,
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: RouteNotFound,
  defaultPendingComponent: RoutePending,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export function App({ host }: { readonly host: AppHost }) {
  return (
    <AppHostProvider host={host}>
      <RegistryContext.Provider value={appAtomRegistry}>
        <DocumentTheme />
        <MotionConfig reducedMotion="user">
          <TooltipProvider delay={800}>
            <ToastProvider>
              <RouterProvider router={router} />
              <Toaster />
            </ToastProvider>
          </TooltipProvider>
        </MotionConfig>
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
