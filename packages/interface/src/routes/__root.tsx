import { colorVars, darkTheme } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { FormDevtoolsPanel } from "@tanstack/react-form-devtools";
import {
  HeadContent,
  Outlet,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";

import type { authClient } from "#lib/auth/client.ts";
import { PostHogProvider } from "#lib/integrations/posthog.tsx";

export const Route = createRootRouteWithContext<{
  auth: {
    data: ReturnType<typeof authClient.useSession>["data"];
    error: ReturnType<typeof authClient.useSession>["error"];
  } | null;
}>()({
  head: () => ({
    scripts: [
      {
        crossOrigin: "anonymous",
        src: "//unpkg.com/react-scan/dist/auto.global.js",
      },
    ],
  }),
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
  const isDark = false;

  return (
    <>
      <HeadContent />
      <PostHogProvider>
        <div {...stylex.props(styles.root, isDark && darkTheme)}>
          <div {...stylex.props(styles.content)}>
            <Outlet />
          </div>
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

const styles = stylex.create({
  root: {
    display: "contents",
  },
  content: {
    backgroundColor: colorVars.background,
    color: colorVars.foreground,
    display: "flex",
    scrollbarColor: `${colorVars.borderStrong} transparent`,
    scrollbarWidth: "thin",
    height: "100%",
    width: "100%",
  },
});
