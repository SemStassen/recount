import { createFileRoute } from "@tanstack/react-router";

import { listViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects"
)({
  beforeLoad: requireWorkspacePermission(workspacePagePermissions.projects),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(listViewableProjectBurnsQuery(workspaceId));
  },
});
