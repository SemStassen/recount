import { createFileRoute, redirect } from "@tanstack/react-router";

import { WorkspaceSettingsPage } from "#features/settings/workspace/workspace-settings-page.tsx";
import { hasWorkspacePermission } from "#lib/workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/workspace/"
)({
  beforeLoad: async ({ context: { workspaceId }, params }) => {
    const isAllowed = await hasWorkspacePermission(
      workspaceId,
      "manageWorkspace"
    );

    if (!isAllowed) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({ to: "/$workspaceSlug/settings", params, replace: true });
    }
  },
  component: WorkspaceSettingsPage,
});
