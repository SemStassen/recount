import { createFileRoute } from "@tanstack/react-router";

import { BillingSettingsPage } from "#features/settings/billing/billing-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/billing/"
)({
  beforeLoad: requireWorkspacePermission("manageBilling"),
  component: BillingSettingsPage,
});
