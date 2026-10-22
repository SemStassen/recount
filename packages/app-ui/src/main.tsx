import "./index.css";
import { RegistryContext } from "@effect/atom-react";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { motionTransitions } from "@recount/ui/motion";
import { Spinner } from "@recount/ui/spinner";
import { Toaster, ToastProvider } from "@recount/ui/toast";
import { TooltipProvider } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { MotionConfig } from "motion/react";

import { appAtomRegistry } from "./atoms/registry.ts";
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

  if (auth.isPending) {
    return (
      <div aria-busy="true" {...stylex.props(styles.loading)}>
        <Spinner />
        <span {...stylex.props(a11yStyles.visuallyHidden)}>
          Loading Recount
        </span>
      </div>
    );
  }

  return (
    <AppHostProvider host={host}>
      <RegistryContext.Provider value={appAtomRegistry}>
        <MotionConfig
          reducedMotion="user"
          transition={motionTransitions.standard}
        >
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
      </RegistryContext.Provider>
    </AppHostProvider>
  );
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
