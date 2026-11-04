import { createFileRoute } from "@tanstack/react-router";

import { BillingSettingsPage } from "#features/settings/billing/billing-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/billing/"
)({
  component: BillingSettingsPage,
});
