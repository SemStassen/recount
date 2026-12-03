import { createFileRoute } from "@tanstack/react-router";

import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities"
)({
  beforeLoad: requireWorkspacePermission("/$workspaceSlug/activities"),
});
