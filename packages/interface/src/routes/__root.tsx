import { TanStackDevtools } from "@tanstack/react-devtools";
import { FormDevtoolsPanel } from "@tanstack/react-form-devtools";
import {
  HeadContent,
  Outlet,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";

import type { authClient } from "#/auth/client.ts";

import PostHogProvider from "../integrations/posthog/provider.tsx";

export const Route = createRootRouteWithContext<{
  auth: {
    data: ReturnType<typeof authClient.useSession>["data"];
    error: ReturnType<typeof authClient.useSession>["error"];
  } | null;
}>()({
  beforeLoad: ({ context: { auth } }) => {
    if (!auth) {
      throw new Error("Auth context cannot be null");
    }

    if (auth.error) {
      throw auth.error;
    }

    return {
      auth: auth.data,
    };
  },
  component: RootLayout,
});

function RootLayout() {
  return (
    <>
      <HeadContent />
      <PostHogProvider>
        <div
          style={{
            display: "contents",
          }}
        >
          <Outlet />
        </div>
      </PostHogProvider>
      <TanStackDevtools
        config={{
          position: "bottom-right",
        }}
        plugins={[
          {
            name: "Tanstack Router",
            render: <TanStackRouterDevtoolsPanel />,
          },
          {
            name: "Tanstack Form",
            render: <FormDevtoolsPanel />,
          },
        ]}
      />
    </>
  );
}
