import "./index.css";
import { RouterProvider, createRouter } from "@tanstack/react-router";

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
    <RouterProvider
      router={router}
      context={{
        auth: {
          data: auth.data,
          error: auth.error,
        },
      }}
    />
  );
}
