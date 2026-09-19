import * as stylex from "@stylexjs/stylex";
import { createFileRoute, redirect, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_app")({
  beforeLoad: ({ context: { auth }, location }) => {
    if (!auth) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({
        to: "/login",
        search: {
          redirect: location.href,
        },
      });
    }

    return { auth };
  },
});
