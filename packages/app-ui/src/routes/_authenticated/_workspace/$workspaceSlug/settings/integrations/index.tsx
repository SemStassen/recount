import { createFileRoute, redirect } from "@tanstack/react-router";

import { IntegrationsSettingsPage } from "#features/settings/integrations/integrations-settings-page.tsx";
import { hasWorkspacePermission } from "#lib/workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/integrations/"
)({
  beforeLoad: async ({ context: { workspaceId }, params }) => {
    const isAllowed = await hasWorkspacePermission(
      workspaceId,
      "manageIntegrations"
    );

    if (!isAllowed) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({ to: "/$workspaceSlug/settings", params, replace: true });
    }
  },
  component: IntegrationsSettingsPage,
});
