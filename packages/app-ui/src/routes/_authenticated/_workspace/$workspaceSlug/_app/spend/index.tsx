import { createFileRoute } from "@tanstack/react-router";

import { SpendPage } from "#features/spend/spend-page.tsx";
import { spendsTableQueries } from "#features/spend/spends-table.tsx";
import { requireWorkspacePermission } from "#lib/workspace-permission.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/spend/"
)({
  beforeLoad: requireWorkspacePermission("manageBilling"),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(...spendsTableQueries(workspaceId));
  },
  component: SpendPage,
});
