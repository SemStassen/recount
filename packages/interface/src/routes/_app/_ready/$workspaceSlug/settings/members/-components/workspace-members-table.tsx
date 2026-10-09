import { DateTime } from "effect";

import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { formatLocalDate } from "#lib/utils/date-time-format.ts";

const roleLabels = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

const columnHelper = createAppColumnHelper<WorkspaceMemberView>();

const columns = columnHelper.columns([
  columnHelper.accessor("username", {
    header: "Username",
    sortFn: "text",
  }),
  columnHelper.accessor("role", {
    header: "Role",
    sortFn: "text",
    cell: ({ getValue }) => roleLabels[getValue()],
  }),
  columnHelper.accessor((member) => member.createdAt.epochMilliseconds, {
    id: "joined",
    header: "Joined",
    cell: ({ row }) => (
      <time dateTime={DateTime.formatIso(row.original.createdAt)}>
        {formatLocalDate(row.original.createdAt)}
      </time>
    ),
  }),
]);

interface WorkspaceMembersTableProps {
  members: ReadonlyArray<WorkspaceMemberView>;
}

export function WorkspaceMembersTable({ members }: WorkspaceMembersTableProps) {
  const table = useAppTable(
    {
      columns,
      data: members,
      getRowId: (member) => member.id,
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
        <table.Body>
          {() =>
            table
              .getRowModel()
              .rows.map((row) => <table.Row key={row.id} row={row} />)
          }
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}
