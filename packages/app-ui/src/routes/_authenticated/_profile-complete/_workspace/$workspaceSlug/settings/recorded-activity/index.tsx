import { createFileRoute } from "@tanstack/react-router";

import { RecordedActivitySettingsPage } from "#features/settings/recorded-activity/recorded-activity-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/recorded-activity/"
)({
  component: RecordedActivitySettingsPage,
});
