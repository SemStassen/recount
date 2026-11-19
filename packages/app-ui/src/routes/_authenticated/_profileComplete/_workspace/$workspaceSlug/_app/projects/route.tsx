import { createFileRoute } from "@tanstack/react-router";

import { getViewableProjectBurnsQuery } from "#atoms/budget.ts";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects"
)({
  beforeLoad: requireWorkspacePermission("manageProjects"),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(getViewableProjectBurnsQuery(workspaceId));
  },
});
