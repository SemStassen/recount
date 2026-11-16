import { Button } from "@recount/ui/button";
import { Link } from "@tanstack/react-router";

import { AppEmptyState } from "#components/app-empty-state.tsx";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";

/** Shown until anyone in the Workspace logs time. Each action is a way time gets in. */
export function NoReportTimeYet() {
  const canInvite = useWorkspacePermission("manageWorkspaceMembers");
  const canImport = useWorkspacePermission("manageImports");

  if (!canInvite && !canImport) {
    return (
      <AppEmptyState
        title="Nobody has logged time yet"
        description="Time that anyone in the workspace logs shows up here."
        actions={
          <Button
            variant="secondary"
            nativeButton={false}
            render={<Link from="/$workspaceSlug" to="/$workspaceSlug" />}
          >
            Open calendar
          </Button>
        }
      />
    );
  }

  return (
    <AppEmptyState
      title="Nobody has logged time yet"
      description="Invite your team, or bring in the time you already tracked elsewhere."
      actions={
        <>
          {canInvite && (
            <Button
              variant="secondary"
              nativeButton={false}
              render={
                <Link
                  from="/$workspaceSlug"
                  to="/$workspaceSlug/settings/members"
                />
              }
            >
              Invite members
            </Button>
          )}
          {canImport && (
            <Button
              variant="secondary"
              nativeButton={false}
              render={
                <Link
                  from="/$workspaceSlug"
                  to="/$workspaceSlug/settings/imports"
                />
              }
            >
              Import
            </Button>
          )}
        </>
      }
    />
  );
}
