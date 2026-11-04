import { createFileRoute, redirect } from "@tanstack/react-router";

import { hasWorkspacePermission } from "#lib/workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities"
)({
  beforeLoad: async ({ context: { workspaceId }, params }) => {
    const isAllowed = await hasWorkspacePermission(
      workspaceId,
      "manageActivities"
    );

    if (!isAllowed) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({ to: "/$workspaceSlug", params, replace: true });
    }
  },
});
