import { createFileRoute } from "@tanstack/react-router";

import { IntegrationsSettingsPage } from "#features/settings/integrations/integrations-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/integrations/"
)({
  component: IntegrationsSettingsPage,
});
