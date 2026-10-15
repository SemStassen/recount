import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/"
)({
  beforeLoad: ({ params }) => {
    /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
    throw redirect({
      to: "/$workspaceSlug/settings/preferences",
      params,
      replace: true,
    });
  },
});
