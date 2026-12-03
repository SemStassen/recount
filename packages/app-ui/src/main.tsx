import "./index.css";
import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { Toaster, ToastProvider } from "@recount/ui/toast";
import { TooltipProvider } from "@recount/ui/tooltip";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { Cause, Effect, Predicate } from "effect";
import { MotionConfig } from "motion/react";
import { useLayoutEffect } from "react";
import type { RootOptions } from "react-dom/client";

import { appAtomRegistry } from "./atoms/app-atom-registry.ts";
import { themePreferenceAtom } from "./atoms/device-settings.ts";
import { ConfirmationDialog } from "./components/confirmation-dialog.tsx";
import { RouteError } from "./components/route-fallback/route-error.tsx";
import { RouteNotFound } from "./components/route-fallback/route-not-found.tsx";
import { RoutePending } from "./components/route-fallback/route-pending.tsx";
import { AppHostProvider } from "./host/app-host.tsx";
import type { AppHost } from "./host/app-host.tsx";
import { routeTree } from "./routeTree.gen.ts";
import { Analytics } from "./runtime/analytics.ts";
import { appToastManager } from "./runtime/app-toast-manager.ts";
import { appRuntime, runForkReportFailure } from "./runtime/runtime.ts";

const router = createRouter({
  routeTree,
  scrollRestoration: true,
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: RouteNotFound,
  defaultPendingComponent: RoutePending,
  defaultOnCatch: (error) => {
    runForkReportFailure(
      Predicate.hasProperty(error, "_tag")
        ? Cause.fail(error)
        : Cause.die(error)
    );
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

/** Options for the React root: a render error that no error boundary catches is reported too. */
export const appRootOptions: RootOptions = {
  onUncaughtError: (error) => {
    runForkReportFailure(Cause.die(error));
  },
};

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

interface AppProps {
  readonly host: AppHost;
}

export function App({ host }: AppProps) {
  return (
    <AppHostProvider host={host}>
      <RegistryContext.Provider value={appAtomRegistry}>
        <DocumentTheme />
        <MotionConfig reducedMotion="user">
          <HotkeysProvider defaultOptions={{ hotkey: { requireReset: true } }}>
            <TooltipProvider delay={800}>
              <ToastProvider toastManager={appToastManager}>
                <RouterProvider router={router} />
                <ConfirmationDialog />
                <Toaster />
              </ToastProvider>
            </TooltipProvider>
          </HotkeysProvider>
        </MotionConfig>
      </RegistryContext.Provider>
    </AppHostProvider>
  );
}
