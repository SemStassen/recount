import type { WorkspaceRole } from "@recount/kernel";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { useMemo } from "react";
import type { Dispatch, SetStateAction } from "react";

import type { WorkspaceInvitationView } from "#atoms/workspace-invitations.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { formatLocalDate } from "#lib/utils/date-time-format.ts";

import { WorkspaceInvitationMenu } from "./workspace-invitation-menu.tsx";

const roleLabels = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

/** Members and pending invitations in one shape; only invitation rows carry `invitation`. */
interface WorkspaceMemberRow {
  readonly key: string;
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly role: WorkspaceRole | null;
  readonly createdAt: DateTime.Utc;
  readonly invitation: WorkspaceInvitationView | null;
}

const columnHelper = createAppColumnHelper<WorkspaceMemberRow>();

const columns = columnHelper.columns([
  columnHelper.accessor("name", {
    header: "Name",
    sortFn: "text",
    cell: ({ getValue, row }) => (
      <div {...stylex.props(styles.nameCell)}>
        <AppAvatar imageUrl={row.original.avatarUrl} name={getValue()} />
        {getValue()}
      </div>
    ),
  }),
  columnHelper.accessor("role", {
    header: "Role",
    sortFn: "text",
    cell: ({ getValue }) => {
      const role = getValue();

      return role === null ? "—" : roleLabels[role];
    },
  }),
  columnHelper.accessor((row) => row.createdAt.epochMilliseconds, {
    id: "date",
    header: "Joined",
    enableGlobalFilter: false,
    cell: ({ row }) => {
      const date = row.original.createdAt;

      return (
        <time dateTime={DateTime.formatIso(date)}>{formatLocalDate(date)}</time>
      );
    },
  }),
  columnHelper.display({
    id: "actions",
    header: "",
    cell: ({ row }) =>
      row.original.invitation === null ? null : (
        <WorkspaceInvitationMenu invitation={row.original.invitation} />
      ),
  }),
]);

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
  const data = useMemo<ReadonlyArray<WorkspaceMemberRow>>(
    () => [
      ...members.map((member) => ({
        key: `member:${member.id}`,
        name: member.username,
        avatarUrl: member.avatarUrl,
        role: member.role,
        createdAt: member.createdAt,
        invitation: null,
      })),
      ...invitations.map((invitation) => ({
        key: `invitation:${invitation.id}`,
        name: invitation.email,
        avatarUrl: null,
        role: null,
        createdAt: invitation.createdAt,
        invitation,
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
      getRowId: (row) => row.key,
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
              <table.Group label="Active">
                {() =>
                  table
                    .getRowModel()
                    .rows.filter((row) => row.original.invitation === null)
                    .map((row) => <table.Row key={row.id} row={row} />)
                }
              </table.Group>
              <table.Group label="Invited">
                {() =>
                  table
                    .getRowModel()
                    .rows.filter((row) => row.original.invitation !== null)
                    .map((row) => <table.Row key={row.id} row={row} />)
                }
              </table.Group>
            </table.Content>
          )
        }
      </table.Subscribe>
    </table.AppTable>
  );
}

const styles = stylex.create({
  nameCell: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});
