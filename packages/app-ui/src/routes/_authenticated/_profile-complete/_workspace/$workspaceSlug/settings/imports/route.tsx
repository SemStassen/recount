import { createFileRoute } from "@tanstack/react-router";

import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/imports"
)({
  beforeLoad: requireWorkspacePermission("/$workspaceSlug/settings/imports"),
});
