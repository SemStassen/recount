import "./index.css";
import { RegistryContext } from "@effect/atom-react";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Spinner } from "@recount/ui/spinner";
import { Toaster, ToastProvider } from "@recount/ui/toast";
import { TooltipProvider } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { RouterProvider, createRouter } from "@tanstack/react-router";

import { appAtomRegistry } from "./atoms/registry.ts";
import { authClient } from "./lib/auth/client.ts";
import { AppPlatformProvider } from "./platform/app-platform.tsx";
import type { AppPlatform } from "./platform/app-platform.tsx";
import { routeTree } from "./routeTree.gen.ts";

const router = createRouter({
  routeTree,
  scrollRestoration: true,
  defaultPreload: "intent",
  defaultPreloadStaleTime: 0,
  context: {
    auth: null,
  },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export function App({ platform }: { readonly platform: AppPlatform }) {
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
    <AppPlatformProvider platform={platform}>
      <RegistryContext.Provider value={appAtomRegistry}>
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
      </RegistryContext.Provider>
    </AppPlatformProvider>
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
