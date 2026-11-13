import { useAtomValue } from "@effect/atom-react";
import { workspaceInvitationStatusAt } from "@recount/domain/workspace-invitation";
import {
  assignableWorkspaceRoles,
  canRemoveWorkspaceMember,
} from "@recount/domain/workspace-member";
import { Badge } from "@recount/ui/badge";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { useMemo } from "react";
import type { Dispatch, SetStateAction } from "react";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import type { WorkspaceInvitationView } from "#atoms/workspace-invitations.ts";
import type {
  ActiveWorkspaceMemberView,
  InactiveWorkspaceMemberView,
  WorkspaceMemberView,
} from "#atoms/workspace-members.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { ActiveMemberMenu } from "./active-member-menu.tsx";
import { InactiveMemberMenu } from "./inactive-member-menu.tsx";
import { WorkspaceInvitationMenu } from "./workspace-invitation-menu.tsx";
import { workspaceRoleLabels } from "./workspace-role-labels.ts";

type WorkspaceMemberRow =
  | ({ readonly kind: "active" } & ActiveWorkspaceMemberView)
  | ({ readonly kind: "inactive" } & InactiveWorkspaceMemberView)
  | ({
      readonly kind: "invitation";
      /** The username of the Inactive Member that accepting claims. */
      readonly joinsAs: string | undefined;
    } & WorkspaceInvitationView);

const columnHelper = createAppColumnHelper<WorkspaceMemberRow>();

const styles = stylex.create({
  nameCell: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});

interface WorkspaceMembersTableProps {
  members: ReadonlyArray<WorkspaceMemberView>;
  invitations: ReadonlyArray<WorkspaceInvitationView>;
  search: string;
  onSearchChange: Dispatch<SetStateAction<string>>;
}

export function WorkspaceMembersTable({
  members,
  invitations,
  search,
  onSearchChange,
}: WorkspaceMembersTableProps) {
  const now = useAtomValue(nowUtcMinuteAtom);

  const selfWorkspaceMember = useWorkspaceAtomSuspense(
    getSelfWorkspaceMemberQuery
  );

  const columns = columnHelper.columns([
    columnHelper.accessor(
      (row) => (row.kind === "invitation" ? row.email : row.username),
      {
        id: "name",
        header: "Name",
        sortFn: "text",
        cell: ({ getValue, row }) => (
          <div {...stylex.props(styles.nameCell)}>
            <AppAvatar
              imageUrl={
                row.original.kind === "invitation"
                  ? null
                  : row.original.avatarUrl
              }
              name={getValue()}
            />
            {getValue()}
            {row.original.kind === "active" &&
            row.original.id === selfWorkspaceMember.id ? (
              <Badge variant="primary">me</Badge>
            ) : null}
            {row.original.kind === "inactive" ? (
              <Badge>
                {row.original.userId === null ? "imported" : "suspended"}
              </Badge>
            ) : null}
            {row.original.kind === "invitation" &&
            workspaceInvitationStatusAt(row.original, now) === "expired" ? (
              <Badge>expired</Badge>
            ) : null}
            {row.original.kind === "invitation" &&
            row.original.joinsAs != null ? (
              <Badge>joins as {row.original.joinsAs}</Badge>
            ) : null}
          </div>
        ),
      }
    ),
    columnHelper.accessor(
      (row) => (row.kind === "active" ? row.role : undefined),
      {
        id: "role",
        header: "Role",
        sortFn: "text",
        cell: ({ getValue }) => {
          const role = getValue();

          return role === undefined ? "—" : workspaceRoleLabels[role];
        },
      }
    ),
    columnHelper.accessor((row) => row.createdAt.epochMilliseconds, {
      id: "date",
      header: "Joined",
      enableGlobalFilter: false,
      cell: ({ row }) => {
        if (row.original.kind === "inactive" && row.original.userId === null) {
          return "—";
        }

        const date = row.original.createdAt;

        return (
          <time dateTime={DateTime.formatIso(date)}>
            {DateTime.formatLocal(date, { dateStyle: "medium" })}
          </time>
        );
      },
    }),
    columnHelper.display({
      id: "actions",
      header: "",
      cell: ({ row }) => {
        if (row.original.kind === "invitation") {
          return <WorkspaceInvitationMenu invitation={row.original} />;
        }

        if (row.original.kind === "active") {
          const isSelf = row.original.id === selfWorkspaceMember.id;

          return isSelf ||
            canRemoveWorkspaceMember(selfWorkspaceMember, row.original) ? (
            <ActiveMemberMenu
              workspaceMemberId={row.original.id}
              username={row.original.username}
              role={row.original.role}
              assignableRoles={assignableWorkspaceRoles(
                selfWorkspaceMember,
                row.original
              )}
              isSelf={isSelf}
            />
          ) : null;
        }

        return row.original.emails.length > 0 ? (
          <InactiveMemberMenu
            username={row.original.username}
            emails={row.original.emails}
          />
        ) : null;
      },
    }),
  ]);

  const data = useMemo<ReadonlyArray<WorkspaceMemberRow>>(
    () => [
      ...members.map((member) =>
        member.status === "active"
          ? { kind: "active" as const, ...member }
          : { kind: "inactive" as const, ...member }
      ),
      ...invitations.map((invitation) => ({
        kind: "invitation" as const,
        joinsAs: members.find(
          ({ id }) => id === invitation.inactiveWorkspaceMemberId
        )?.username,
        ...invitation,
      })),
    ],
    [members, invitations]
  );

  const table = useAppTable(
    {
      columns,
      data,
      state: { globalFilter: search },
      onGlobalFilterChange: onSearchChange,
      globalFilterFn: "includesString",
      getColumnCanGlobalFilter: (column) =>
        column.id === "name" || column.id === "role",
      getRowId: (row) => `${row.kind}:${row.id}`,
    },
    () => null
  );

  return (
    <table.AppTable>
      <table.Subscribe source={table.atoms.globalFilter}>
        {() =>
          table.getRowModel().rows.length === 0 ? (
            <AppEmptyState title="No matching members" />
          ) : (
            <table.Content
              label="Workspace members"
              columns="minmax(0, 1fr) auto auto auto"
            >
              <table.Header />
              <table.Body
                rows={() => table.getRowModel().rows}
                groups={["Active", "Invited", "Inactive"]}
                groupBy={(row) => {
                  if (row.kind === "invitation") {
                    return "Invited";
                  }

                  return row.kind === "active" ? "Active" : "Inactive";
                }}
              >
                {(row) => <table.Row key={row.id} row={row} />}
              </table.Body>
            </table.Content>
          )
        }
      </table.Subscribe>
    </table.AppTable>
  );
}
