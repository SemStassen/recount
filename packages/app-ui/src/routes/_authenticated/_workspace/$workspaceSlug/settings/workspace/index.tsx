import { createFileRoute } from "@tanstack/react-router";

import { WorkspaceSettingsPage } from "#features/settings/workspace/workspace-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/workspace/"
)({
  component: WorkspaceSettingsPage,
});
