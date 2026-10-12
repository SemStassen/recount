import { DateTime } from "effect";
import { useMemo } from "react";

import type { WorkspaceInvitationView } from "#atoms/workspace-invitations.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { formatLocalDate } from "#lib/utils/date-time-format.ts";

const roleLabels = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

type WorkspaceMemberRow = WorkspaceMemberView | WorkspaceInvitationView;

const columnHelper = createAppColumnHelper<WorkspaceMemberRow>();

const columns = columnHelper.columns([
  columnHelper.accessor(
    (row) => ("username" in row ? row.username : row.email),
    {
      id: "name",
      header: "Name",
      sortFn: "text",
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
    cell: ({ row }) => {
      const date = row.original.createdAt;

      return (
        <time dateTime={DateTime.formatIso(date)}>{formatLocalDate(date)}</time>
      );
    },
  }),
]);

interface WorkspaceMembersTableProps {
  members: ReadonlyArray<WorkspaceMemberView>;
  invitations: ReadonlyArray<WorkspaceInvitationView>;
}

export function WorkspaceMembersTable({
  members,
  invitations,
}: WorkspaceMembersTableProps) {
  const data = useMemo<ReadonlyArray<WorkspaceMemberRow>>(
    () => [...members, ...invitations],
    [members, invitations]
  );

  const table = useAppTable(
    {
      columns,
      data,
      getRowId: (row) =>
        `${"username" in row ? "member" : "invitation"}:${row.id}`,
    },
    () => null
  );

  return (
    <table.AppTable>
      <table.Content
        label="Workspace members"
        columns="minmax(0, 1fr) auto auto"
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
        {invitations.length > 0 && (
          <table.Group label="Invited">
            {() =>
              table
                .getRowModel()
                .rows.filter((row) => "email" in row.original)
                .map((row) => <table.Row key={row.id} row={row} />)
            }
          </table.Group>
        )}
      </table.Content>
    </table.AppTable>
  );
}
