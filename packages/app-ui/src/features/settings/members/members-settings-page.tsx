import { Input } from "@recount/ui/input";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useState } from "react";

import { listPendingWorkspaceInvitationsQuery } from "#atoms/workspace-invitations.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { InviteMemberDialog } from "./invite-member-dialog.tsx";
import { LeaveWorkspaceDialog } from "./leave-workspace-dialog.tsx";
import { RemoveMemberDialog } from "./remove-member-dialog.tsx";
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

  const members = useWorkspaceAtomValue(listWorkspaceMembersQuery);

  const invitations = useWorkspaceAtomValue(
    listPendingWorkspaceInvitationsQuery
  );

  return (
    <AppPage>
      <AppPageContent width="full">
        <SettingsContent title="Members">
          <div {...stylex.props(styles.toolbar)}>
            <Input
              type="search"
              aria-label="Search members"
              placeholder="Search members…"
              value={search}
              onValueChange={setSearch}
              xstyle={styles.search}
            />
            <InviteMemberDialog />
          </div>
          <QueryResult result={members} failureTitle="Couldn't load members">
            {(loadedMembers) => (
              <QueryResult
                result={invitations}
                failureTitle="Couldn't load invitations"
              >
                {(loadedInvitations) => (
                  <WorkspaceMembersTable
                    members={loadedMembers}
                    invitations={loadedInvitations}
                    search={search}
                    onSearchChange={setSearch}
                  />
                )}
              </QueryResult>
            )}
          </QueryResult>
          <RemoveMemberDialog />
          <LeaveWorkspaceDialog />
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
