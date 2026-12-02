import { createFileRoute } from "@tanstack/react-router";

import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities"
)({
  beforeLoad: requireWorkspacePermission(workspacePagePermissions.activities),
});
