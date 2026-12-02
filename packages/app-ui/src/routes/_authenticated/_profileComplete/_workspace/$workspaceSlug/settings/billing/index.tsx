import { createFileRoute } from "@tanstack/react-router";

import { getBillingQuery } from "#atoms/billing.ts";
import { BillingSettingsPage } from "#features/settings/billing/billing-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/billing/"
)({
  beforeLoad: requireWorkspacePermission(
    workspacePagePermissions.billingSettings
  ),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(getBillingQuery(workspaceId));
  },
  component: BillingSettingsPage,
});
