import { Button } from "@recount/ui/button";
import { $color, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import {
  HeadContent,
  Link,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import type { ReactNode } from "react";

import stylesUrl from "../styles.css?url";

// The StyleX plugin serves dev CSS from its own endpoint and appends it to styles.css only in builds.
// oxlint-disable-next-line recount/no-direct-env -- Vite replaces DEV at build time.
const isDev = import.meta.env.DEV;

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Recount" },
    ],
    links: [
      { rel: "stylesheet", href: stylesUrl },
      ...(isDev ? [{ rel: "stylesheet", href: "/virtual:stylex.css" }] : []),
      { rel: "icon", href: "/favicon.ico" },
    ],
    scripts: isDev
      ? [{ type: "module", src: "/@id/virtual:stylex:runtime" }]
      : [],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
});

function RootDocument({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function NotFound() {
  return (
    <main {...stylex.props(styles.notFound)}>
      <h1 {...stylex.props(styles.notFoundTitle)}>Page not found</h1>
      <p {...stylex.props(styles.notFoundDescription)}>
        This page doesn&rsquo;t exist.
      </p>
      <Button nativeButton={false} render={<Link to="/">Go home</Link>} />
    </main>
  );
}

const styles = stylex.create({
  notFound: {
    gap: $spacing[4],
    paddingInline: $spacing[4],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    textAlign: "center",
    minHeight: "100dvh",
  },
  notFoundTitle: {
    fontSize: "2rem",
    fontWeight: $fontWeight.semibold,
    letterSpacing: "-0.025em",
  },
  notFoundDescription: {
    color: $color.mutedForeground,
  },
});
