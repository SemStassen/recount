import { createFileRoute } from "@tanstack/react-router";

import { RecorderSettingsPage } from "#features/settings/recorder/recorder-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/recorder/"
)({
  component: RecorderSettingsPage,
});
