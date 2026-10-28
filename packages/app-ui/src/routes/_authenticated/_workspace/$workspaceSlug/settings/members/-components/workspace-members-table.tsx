import type { WorkspaceId } from "@recount/kernel";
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

type WorkspaceMemberRow = WorkspaceMemberView | WorkspaceInvitationView;

const columnHelper = createAppColumnHelper<WorkspaceMemberRow>();

const makeColumns = (workspaceId: WorkspaceId) =>
  columnHelper.columns([
    columnHelper.accessor(
      (row) => ("username" in row ? row.username : row.email),
      {
        id: "name",
        header: "Name",
        sortFn: "text",
        cell: ({ getValue, row }) => (
          <div {...stylex.props(styles.nameCell)}>
            <AppAvatar
              workspaceId={workspaceId}
              fileId={
                "avatarFileId" in row.original
                  ? row.original.avatarFileId
                  : null
              }
              name={getValue()}
            />
            {getValue()}
          </div>
        ),
      }
    ),
    columnHelper.accessor((row) => ("role" in row ? row.role : undefined), {
      id: "role",
      header: "Role",
      sortFn: "text",
      cell: ({ getValue }) => {
        const role = getValue();

        return role === undefined ? "—" : roleLabels[role];
      },
    }),
    columnHelper.accessor((row) => row.createdAt.epochMilliseconds, {
      id: "date",
      header: "Joined",
      enableGlobalFilter: false,
      cell: ({ row }) => {
        const date = row.original.createdAt;

        return (
          <time dateTime={DateTime.formatIso(date)}>
            {formatLocalDate(date)}
          </time>
        );
      },
    }),
    columnHelper.display({
      id: "actions",
      header: "",
      cell: ({ row }) =>
        "email" in row.original ? (
          <WorkspaceInvitationMenu invitation={row.original} />
        ) : null,
    }),
  ]);

interface WorkspaceMembersTableProps {
  workspaceId: WorkspaceId;
  members: ReadonlyArray<WorkspaceMemberView>;
  invitations: ReadonlyArray<WorkspaceInvitationView>;
  search: string;
  onSearchChange: Dispatch<SetStateAction<string>>;
}

export function WorkspaceMembersTable({
  workspaceId,
  members,
  invitations,
  search,
  onSearchChange,
}: WorkspaceMembersTableProps) {
  const data = useMemo<ReadonlyArray<WorkspaceMemberRow>>(
    () => [...members, ...invitations],
    [members, invitations]
  );

  const columns = useMemo(() => makeColumns(workspaceId), [workspaceId]);

  const table = useAppTable(
    {
      columns,
      data,
      state: { globalFilter: search },
      onGlobalFilterChange: onSearchChange,
      globalFilterFn: "includesString",
      getColumnCanGlobalFilter: (column) =>
        column.id === "name" || column.id === "role",
      getRowId: (row) =>
        `${"username" in row ? "member" : "invitation"}:${row.id}`,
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
                    .rows.filter((row) => "username" in row.original)
                    .map((row) => <table.Row key={row.id} row={row} />)
                }
              </table.Group>
              <table.Group label="Invited">
                {() =>
                  table
                    .getRowModel()
                    .rows.filter((row) => "email" in row.original)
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
