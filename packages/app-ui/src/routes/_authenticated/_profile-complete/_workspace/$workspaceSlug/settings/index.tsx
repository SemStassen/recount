import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/"
)({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$workspaceSlug/settings/preferences",
      params,
      replace: true,
    });
  },
});
