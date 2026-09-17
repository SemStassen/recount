import "./index.css";
import { RegistryContext } from "@effect/atom-react";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { Effect, Fiber } from "effect";
import { useEffect } from "react";

import { appAtomRegistry } from "./atoms/registry.ts";
import { authClient } from "./auth/client.ts";
import { appRuntime } from "./lib/services/runtime.ts";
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

  useEffect(() => {
    let synchronization: ReturnType<typeof appRuntime.runFork> | undefined;

    if (
      !auth.isPending &&
      platform.screenObservation.kind === "supported" &&
      !(
        (auth.data === null || auth.data === undefined) &&
        auth.error !== null &&
        auth.error !== undefined
      )
    ) {
      const authorization = auth.data
        ? {
            state: "authorized" as const,
            userId: auth.data.user.id,
            expiresAt: new Date(auth.data.session.expiresAt).toISOString(),
          }
        : { state: "signedOut" as const };

      synchronization = appRuntime.runFork(
        platform.screenObservation.operations
          .syncSession(authorization)
          .pipe(
            Effect.catchCause((cause) =>
              Effect.logError(
                "[interface] failed to synchronize tracker authorization.",
                cause
              )
            )
          )
      );
    }

    return () => {
      if (synchronization !== undefined) {
        void appRuntime.runFork(Fiber.interrupt(synchronization));
      }
    };
  }, [auth.data, auth.error, auth.isPending, platform]);

  if (auth.isPending) {
    return <div>Loading...</div>;
  }

  return (
    <AppPlatformProvider platform={platform}>
      <RegistryContext.Provider value={appAtomRegistry}>
        <RouterProvider
          router={router}
          context={{
            auth: {
              data: auth.data,
              error: auth.error,
            },
          }}
        />
      </RegistryContext.Provider>
    </AppPlatformProvider>
  );
}
