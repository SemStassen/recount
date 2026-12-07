import { createFileRoute } from "@tanstack/react-router";

import {
  listViewableProjectBurnsQuery,
  listViewableRetainerPeriodsQuery,
} from "#atoms/budget.ts";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/projects"
)({
  beforeLoad: requireWorkspacePermission("/$workspaceSlug/projects"),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(
      listViewableProjectBurnsQuery(workspaceId),
      listViewableRetainerPeriodsQuery(workspaceId)
    );
  },
});
