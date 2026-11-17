import { createFileRoute } from "@tanstack/react-router";

import { requireWorkspacePermission } from "#lib/workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects"
)({
  beforeLoad: requireWorkspacePermission("manageProjects"),
});
