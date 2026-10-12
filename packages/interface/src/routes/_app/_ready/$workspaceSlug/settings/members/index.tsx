import { createFileRoute } from "@tanstack/react-router";
import { AsyncResult } from "effect/reactivity";

import { listPendingWorkspaceInvitationsQuery } from "#atoms/workspace-invitations.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { InviteMemberDialog } from "#features/workspace-invitation/invite-member-dialog.tsx";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { SettingsContent } from "../-components/settings-content.tsx";
import { WorkspaceMembersTable } from "./-components/workspace-members-table.tsx";

export const Route = createFileRoute(
  "/_app/_ready/$workspaceSlug/settings/members/"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const members = useWorkspaceAtomValue(listWorkspaceMembersQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const invitations = useWorkspaceAtomValue(
    listPendingWorkspaceInvitationsQuery
  ).pipe(AsyncResult.getOrElse(() => []));

  return (
    <AppPage>
      <AppPageContent width="full">
        <SettingsContent title="Members">
          <div>
            <InviteMemberDialog />
          </div>
          {members.length === 0 && invitations.length === 0 ? (
            <AppEmptyState
              title="No workspace members"
              description="This workspace has no members yet."
            />
          ) : (
            <WorkspaceMembersTable
              members={members}
              invitations={invitations}
            />
          )}
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
