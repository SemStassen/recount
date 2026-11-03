import type { Client } from "@recount/domain/client";
import { MenuItem } from "@recount/ui/menu";
import { Link } from "@tanstack/react-router";
import type { Array } from "effect";

import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { deleteClientDialogHandle } from "#features/client/delete-client-dialog.tsx";

const handleOpenDeleteClientDialog = (id: Client["id"]) => {
  deleteClientDialogHandle.openWithPayload(id);
};

const columnHelper = createAppColumnHelper<Client>();

const columns = columnHelper.columns([
  columnHelper.accessor("name", {
    header: "Client",
    sortFn: "text",
  }),
  columnHelper.display({
    id: "status",
    header: "Status",
    cell: ({ row }) =>
      row.original.archivedAt === null ? "Active" : "Archived",
  }),
  columnHelper.display({
    id: "actions",
    header: "Actions",
    cell: ({ cell, row }) => (
      <cell.MenuCell label={`Actions for ${row.original.name}`}>
        <MenuItem
          onClick={() => {
            handleOpenDeleteClientDialog(row.original.id);
          }}
        >
          Delete
        </MenuItem>
      </cell.MenuCell>
    ),
  }),
]);

interface ClientsTableProps {
  clients: Array.NonEmptyReadonlyArray<Client>;
}

export function ClientsTable({ clients }: ClientsTableProps) {
  const table = useAppTable(
    {
      columns,
      data: clients,
      getRowId: (client) => client.id,
    },
    () => null
  );

  return (
    <table.AppTable>
      <table.Content
        label="Clients"
        columns={`repeat(${columns.length - 1}, 1fr) auto`}
      >
        <table.Header />
        <table.Body>
          {() =>
            table.getRowModel().rows.map((row) => (
              <table.Row
                key={row.id}
                row={row}
                render={
                  <Link
                    from="/$workspaceSlug"
                    to="/$workspaceSlug/clients/$clientId"
                    params={{
                      clientId: row.original.id,
                    }}
                  />
                }
              />
            ))
          }
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}
