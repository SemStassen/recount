import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ context: { auth }, location }) => {
    if (!auth) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }

    return { auth };
  },
});
