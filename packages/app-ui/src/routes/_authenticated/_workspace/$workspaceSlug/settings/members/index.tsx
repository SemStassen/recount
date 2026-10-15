import { Input } from "@recount/ui/input";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute } from "@tanstack/react-router";
import { AsyncResult } from "effect/reactivity";
import { useState } from "react";

import { listPendingWorkspaceInvitationsQuery } from "#atoms/workspace-invitations.ts";
import { listWorkspaceMembersQuery } from "#atoms/workspace-members.ts";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { InviteMemberDialog } from "#features/workspace-invitation/invite-member-dialog.tsx";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { SettingsContent } from "../-components/settings-content.tsx";
import { WorkspaceMembersTable } from "./-components/workspace-members-table.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/members/"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const [search, setSearch] = useState("");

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
          <WorkspaceMembersTable
            members={members}
            invitations={invitations}
            search={search}
            onSearchChange={setSearch}
          />
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}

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
