import { Input } from "@recount/ui/input";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useState } from "react";

import { listPendingWorkspaceInvitationsQuery } from "#atoms/workspace-invitation.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-member.ts";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import { useWorkspaceAtomValue } from "#hooks/use-workspace-atom.ts";

import { InviteWorkspaceMemberDialog } from "./invite-workspace-member-dialog.tsx";
import { SuspendWorkspaceMemberDialog } from "./suspend-workspace-member-dialog.tsx";
import { WorkspaceMembersTable } from "./workspace-members-table.tsx";

const styles = stylex.create({
  toolbar: {
    gap: $spacing[4],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
  },
  search: {
    minWidth: 0,
    width: 280,
  },
});

export function MembersSettingsPage() {
  const [search, setSearch] = useState("");

  const workspaceMembers = useWorkspaceAtomValue(listWorkspaceMembersQuery);

  const invitations = useWorkspaceAtomValue(
    listPendingWorkspaceInvitationsQuery
  );

  return (
    <AppPage>
      <AppPageContent width="full">
        <SettingsContent title="Members">
          <div {...stylex.props(styles.toolbar)}>
            <Input
              variant="default"
              type="search"
              aria-label="Search members"
              placeholder="Search members…"
              value={search}
              onValueChange={setSearch}
              xstyle={styles.search}
            />
            <InviteWorkspaceMemberDialog />
          </div>
          <QueryResult
            result={workspaceMembers}
            failureTitle="Couldn't load members"
          >
            {(loadedWorkspaceMembers) => (
              <QueryResult
                result={invitations}
                failureTitle="Couldn't load invitations"
              >
                {(loadedInvitations) => (
                  <WorkspaceMembersTable
                    workspaceMembers={loadedWorkspaceMembers}
                    invitations={loadedInvitations}
                    search={search}
                    onSearchChange={setSearch}
                  />
                )}
              </QueryResult>
            )}
          </QueryResult>
          <SuspendWorkspaceMemberDialog />
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
