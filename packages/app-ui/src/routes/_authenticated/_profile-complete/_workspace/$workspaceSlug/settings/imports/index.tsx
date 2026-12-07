import { createFileRoute } from "@tanstack/react-router";

import { ImportsSettingsPage } from "#features/settings/imports/imports-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/imports/"
)({
  component: ImportsSettingsPage,
});
