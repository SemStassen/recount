import { createFileRoute } from "@tanstack/react-router";

import { IntegrationsSettingsPage } from "#features/settings/integrations/integrations-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/integrations/"
)({
  beforeLoad: requireWorkspacePermission(
    workspacePagePermissions.integrationsSettings
  ),
  component: IntegrationsSettingsPage,
});
