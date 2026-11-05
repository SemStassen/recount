import { createFileRoute, redirect } from "@tanstack/react-router";

import { isProfileComplete } from "#atoms/session.ts";

export const Route = createFileRoute("/_authenticated/_profileComplete")({
  beforeLoad: ({ context: { auth }, location }) => {
    if (!isProfileComplete(auth.user)) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({ to: "/user", search: { redirect: location.href } });
    }
  },
});
