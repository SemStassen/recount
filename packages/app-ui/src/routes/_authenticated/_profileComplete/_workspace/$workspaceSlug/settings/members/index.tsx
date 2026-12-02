import { createFileRoute } from "@tanstack/react-router";

import { listPendingWorkspaceInvitationsQuery } from "#atoms/workspace-invitation.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-member.ts";
import { MembersSettingsPage } from "#features/settings/members/members-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/members/"
)({
  beforeLoad: requireWorkspacePermission(
    workspacePagePermissions.membersSettings
  ),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(
      listWorkspaceMembersQuery(workspaceId),
      listPendingWorkspaceInvitationsQuery(workspaceId)
    );
  },
  component: MembersSettingsPage,
});
