import type { Client } from "@recount/domain/client";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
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
    // Rows are links, so clicks in the menu must not reach the row.
    cell: ({ row }) => (
      <Menu>
        <MenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Actions for ${row.original.name}`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
            >
              <Icons.DotsVertical aria-hidden="true" />
            </Button>
          }
        />
        <MenuContent
          align="end"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <MenuItem
            onClick={() => {
              handleOpenDeleteClientDialog(row.original.id);
            }}
          >
            Delete
          </MenuItem>
        </MenuContent>
      </Menu>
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
