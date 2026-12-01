import { createFileRoute } from "@tanstack/react-router";

import { ProfileSettingsPage } from "#features/settings/profile/profile-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/profile/"
)({ component: ProfileSettingsPage });
