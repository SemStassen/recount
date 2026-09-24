import type { ClientId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Link } from "@tanstack/react-router";
import type { Array, DateTime } from "effect";

import { createAppColumnHelper, useAppTable } from "#/components/app-table.tsx";
import { deleteClientDialogHandle } from "#/features/client/delete-client-dialog.tsx";

interface Client {
  id: ClientId;
  name: string;
  archivedAt: DateTime.Utc | null;
}

const handleOpenDeleteClientDialog = (id: ClientId) => {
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
    cell: ({ row }) => (
      <Button
        type="button"
        variant="ghost"
        aria-label={`Delete ${row.original.name}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          handleOpenDeleteClientDialog(row.original.id);
        }}
      >
        <Icons.Close />
      </Button>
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
      <table.Content label="Clients">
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
