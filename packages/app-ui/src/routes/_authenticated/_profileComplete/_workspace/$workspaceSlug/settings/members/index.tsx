import { createFileRoute } from "@tanstack/react-router";

import { MembersSettingsPage } from "#features/settings/members/members-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/members/"
)({
  beforeLoad: requireWorkspacePermission("/$workspaceSlug/settings/members"),
  component: MembersSettingsPage,
});
