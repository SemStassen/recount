import { createFileRoute } from "@tanstack/react-router";

import { MembersSettingsPage } from "#features/settings/members/members-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/members/"
)({
  component: MembersSettingsPage,
});
