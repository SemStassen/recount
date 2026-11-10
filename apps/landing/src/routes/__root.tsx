import geistLatin from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import { Button } from "@recount/ui/button";
import {
  $breakpoint,
  $color,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Header } from "../components/header.tsx";

import "../styles.css";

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
      ...(isDev ? [{ rel: "stylesheet", href: "/virtual:stylex.css" }] : []),
      // Fetch the font with the HTML, not after the CSS, so text paints in Geist right away.
      {
        rel: "preload",
        href: geistLatin,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
    scripts: isDev
      ? [{ type: "module", src: "/@id/virtual:stylex:runtime" }]
      : [],
  }),
  shellComponent: RootDocument,
  component: RootLayout,
  notFoundComponent: NotFound,
});

interface RootDocumentProps {
  readonly children: ReactNode;
}

function RootDocument({ children }: RootDocumentProps) {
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

function RootLayout() {
  return (
    <div {...stylex.props(styles.page)}>
      <Header />
      <Outlet />
    </div>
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
  page: {
    marginInline: "auto",
    paddingInline: {
      default: $spacing[8],
      [$breakpoint.mobile]: $spacing[4],
    },
    display: "flex",
    flexDirection: "column",
    maxWidth: "1120px",
    minHeight: "100dvh",
  },
  notFound: {
    gap: $spacing[4],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    justifyContent: "center",
    textAlign: "center",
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
