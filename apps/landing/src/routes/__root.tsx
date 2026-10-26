import {
  HeadContent,
  Outlet,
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
  component: RootDocument,
});

function RootDocument() {
  return (
    <Document>
      <Outlet />
    </Document>
  );
}

function Document({ children }: { readonly children: ReactNode }) {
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
