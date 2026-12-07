import { createFileRoute } from "@tanstack/react-router";

import { getBillingQuery } from "#atoms/billing.ts";
import { BillingSettingsPage } from "#features/settings/billing/billing-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/billing/"
)({
  beforeLoad: requireWorkspacePermission("/$workspaceSlug/settings/billing"),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(getBillingQuery(workspaceId));
  },
  component: BillingSettingsPage,
});
