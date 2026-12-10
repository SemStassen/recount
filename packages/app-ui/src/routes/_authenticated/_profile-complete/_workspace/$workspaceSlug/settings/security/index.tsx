import { createFileRoute } from "@tanstack/react-router";

import { SecuritySettingsPage } from "#features/settings/security/security-settings-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/security/"
)({ component: SecuritySettingsPage });
