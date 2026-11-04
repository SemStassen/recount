import { effectiveHourlyRate } from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import { MenuItem } from "@recount/ui/menu";
import { Link } from "@tanstack/react-router";
import { BigDecimal } from "effect";
import type { Array } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { deleteClientDialogHandle } from "#features/client/delete-client-dialog.tsx";
import { useMoneyFormat } from "#hooks/use-money-format.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

const handleOpenDeleteClientDialog = (id: Client["id"]) => {
  deleteClientDialogHandle.openWithPayload(id);
};

const columnHelper = createAppColumnHelper<
  Client & { hourlyRate: HourlyRateAmount | null }
>();

interface ClientsTableProps {
  clients: Array.NonEmptyReadonlyArray<Client>;
}

export function ClientsTable({ clients }: ClientsTableProps) {
  const billing = useWorkspaceAtomSuspense(getBillingQuery);
  const moneyFormat = useMoneyFormat();

  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: "Client",
      sortFn: "text",
    }),
    columnHelper.accessor(
      (client) =>
        client.hourlyRate === null
          ? undefined
          : BigDecimal.toNumberUnsafe(client.hourlyRate),
      {
        id: "hourlyRate",
        header: "Hourly rate",
        sortFn: "number",
        sortUndefined: "last",
        cell: ({ row }) =>
          row.original.hourlyRate === null
            ? "—"
            : moneyFormat.formatHourlyRate(row.original.hourlyRate),
      }
    ),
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

  const table = useAppTable(
    {
      columns,
      data: clients.map((client) => ({
        ...client,
        hourlyRate: effectiveHourlyRate(billing.hourlyRates, {
          projectId: null,
          clientId: client.id,
        }),
      })),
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
