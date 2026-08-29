import "./index.css";
import { RegistryContext } from "@effect/atom-react";
import { RouterProvider, createRouter } from "@tanstack/react-router";

import { appAtomRegistry } from "./atoms/registry.ts";
import { authClient } from "./auth/client.ts";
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

export function App() {
  const auth = authClient.useSession();

  if (auth.isPending) {
    return <div>Loading...</div>;
  }

  return (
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
  );
}
