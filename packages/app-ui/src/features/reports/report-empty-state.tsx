import { Button } from "@recount/ui/button";
import { Link } from "@tanstack/react-router";

import { AppEmptyState } from "#components/app-empty-state.tsx";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";

type ReportEmptyReason =
  | { readonly kind: "newWorkspace" }
  | {
      readonly kind: "quietPeriod";
      readonly periodLabel: string;
      /** Null when the shown period is the current one. */
      readonly backToCurrent: {
        readonly label: string;
        readonly onClick: () => void;
      } | null;
    }
  | { readonly kind: "filteredOut"; readonly onClearFilters: () => void };

interface ReportEmptyStateProps {
  readonly reason: ReportEmptyReason;
}

export function ReportEmptyState({ reason }: ReportEmptyStateProps) {
  const canInvite = useWorkspacePermission("manageWorkspaceMembers");
  const canImport = useWorkspacePermission("manageImports");

  if (reason.kind === "newWorkspace") {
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

  if (reason.kind === "filteredOut") {
    return (
      <AppEmptyState
        title="No time matches these filters"
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              reason.onClearFilters();
            }}
          >
            Clear filters
          </Button>
        }
      />
    );
  }

  const { backToCurrent } = reason;

  return (
    <AppEmptyState
      title={`No time logged in ${reason.periodLabel}`}
      description="Time entries that start in this period appear here."
      actions={
        backToCurrent == null ? undefined : (
          <Button
            variant="secondary"
            onClick={() => {
              backToCurrent.onClick();
            }}
          >
            {backToCurrent.label}
          </Button>
        )
      }
    />
  );
}
