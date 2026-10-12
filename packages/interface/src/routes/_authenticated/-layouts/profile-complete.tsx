import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/_profileComplete")({
  beforeLoad: ({ context: { auth }, location }) => {
    if (auth.user.name === "") {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({ to: "/user", search: { redirect: location.href } });
    }
  },
});
