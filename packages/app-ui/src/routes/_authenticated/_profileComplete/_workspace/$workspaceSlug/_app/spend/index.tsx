import { createFileRoute } from "@tanstack/react-router";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { listViewableSpendsQuery } from "#atoms/spend.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-member.ts";
import { SpendPage } from "#features/spend/spend-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/spend/"
)({
  beforeLoad: requireWorkspacePermission(workspacePagePermissions.spend),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(
      listViewableSpendsQuery(workspaceId),
      listWorkspaceMembersQuery(workspaceId),
      getViewableBillingQuery(workspaceId)
    );
  },
  component: SpendPage,
});
