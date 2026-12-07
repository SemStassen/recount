import { createFileRoute } from "@tanstack/react-router";

import { listPendingWorkspaceInvitationsQuery } from "#atoms/workspace-invitation.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-member.ts";
import { MembersSettingsPage } from "#features/settings/members/members-settings-page.tsx";
import { requireWorkspacePermission } from "#lib/require-workspace-permission.ts";
import { preloadQueries } from "#runtime/preload-queries.ts";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings/members/"
)({
  beforeLoad: requireWorkspacePermission("/$workspaceSlug/settings/members"),
  loader: async ({ context: { workspaceId } }) => {
    await preloadQueries(
      listWorkspaceMembersQuery(workspaceId),
      listPendingWorkspaceInvitationsQuery(workspaceId)
    );
  },
  component: MembersSettingsPage,
});
