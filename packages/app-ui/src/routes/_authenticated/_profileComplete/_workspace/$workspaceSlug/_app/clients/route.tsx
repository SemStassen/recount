import { createFileRoute } from "@tanstack/react-router";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/clients"
)({
  beforeLoad: requireWorkspacePermission(workspacePagePermissions.clients),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(getViewableBillingQuery(workspaceId));
  },
});
