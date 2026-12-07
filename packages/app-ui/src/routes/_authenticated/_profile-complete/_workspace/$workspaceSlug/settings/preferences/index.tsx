import { createFileRoute } from "@tanstack/react-router";

import { PreferencesSettingsPage } from "#features/settings/preferences/preferences-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/preferences/"
)({
  component: PreferencesSettingsPage,
});
