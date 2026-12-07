import { createFileRoute } from "@tanstack/react-router";

import { WorkspaceSettingsPage } from "#features/settings/workspace/workspace-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/workspace/"
)({
  beforeLoad: requireWorkspacePermission("/$workspaceSlug/settings/workspace"),
  component: WorkspaceSettingsPage,
});
