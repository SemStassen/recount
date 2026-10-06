import { colorVars, darkTheme } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import {
  HeadContent,
  Outlet,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import { Suspense, lazy } from "react";

import type { authClient } from "#lib/auth/client.ts";
import { PostHogProvider } from "#lib/integrations/posthog.tsx";

const DeveloperTools = import.meta.env.DEV
  ? lazy(async () => {
      // ast-grep-ignore: no-dynamic-import -- Lazy-load development-only tools.
      const module = await import("#components/developer-tools.tsx");

      return { default: module.DeveloperTools };
    })
  : null;

export const Route = createRootRouteWithContext<{
  auth: {
    data: ReturnType<typeof authClient.useSession>["data"];
    error: ReturnType<typeof authClient.useSession>["error"];
  } | null;
}>()({
  head: () => ({
    scripts: import.meta.env.DEV
      ? [
          {
            crossOrigin: "anonymous",
            src: "//unpkg.com/react-scan/dist/auto.global.js",
          },
        ]
      : [],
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
            {DeveloperTools && (
              <Suspense fallback={null}>
                <DeveloperTools />
              </Suspense>
            )}
          </div>
        </div>
      </PostHogProvider>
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
    flexDirection: "column",
    scrollbarColor: `${colorVars.borderStrong} transparent`,
    scrollbarWidth: "thin",
    height: "100%",
    width: "100%",
  },
});
