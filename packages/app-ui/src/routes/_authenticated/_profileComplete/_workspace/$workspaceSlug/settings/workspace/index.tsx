import { createFileRoute } from "@tanstack/react-router";

import { WorkspaceSettingsPage } from "#features/settings/workspace/workspace-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/workspace/"
)({
  beforeLoad: requireWorkspacePermission(
    workspacePagePermissions.workspaceSettings
  ),
  component: WorkspaceSettingsPage,
});
