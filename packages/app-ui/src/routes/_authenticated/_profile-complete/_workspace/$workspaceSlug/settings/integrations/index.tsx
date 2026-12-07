import { createFileRoute } from "@tanstack/react-router";

import { IntegrationsSettingsPage } from "#features/settings/integrations/integrations-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/integrations/"
)({
  beforeLoad: requireWorkspacePermission(
    "/$workspaceSlug/settings/integrations"
  ),
  component: IntegrationsSettingsPage,
});
