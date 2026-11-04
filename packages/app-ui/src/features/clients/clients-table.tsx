import { effectiveHourlyRate } from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import { MenuItem } from "@recount/ui/menu";
import { Link } from "@tanstack/react-router";
import { BigDecimal } from "effect";
import type { Array } from "effect";

import { getBillingQuery } from "#atoms/billing.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { useMoneyFormat } from "#hooks/use-money-format.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { deleteClientDialogHandle } from "./delete-client-dialog.tsx";
import { useClientArchive } from "./use-client-archive.ts";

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
  const clientArchive = useClientArchive();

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
      id: "actions",
      header: "Actions",
      cell: ({ cell, row }) => (
        <cell.MenuCell label={`Actions for ${row.original.name}`}>
          {row.original.archivedAt == null ? (
            <MenuItem
              disabled={clientArchive.isPending}
              onClick={() => {
                void clientArchive.archive(row.original.id);
              }}
            >
              Archive
            </MenuItem>
          ) : (
            <MenuItem
              disabled={clientArchive.isPending}
              onClick={() => {
                void clientArchive.unarchive(row.original.id);
              }}
            >
              Unarchive
            </MenuItem>
          )}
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

  const renderRow = (
    row: ReturnType<typeof table.getRowModel>["rows"][number]
  ) => (
    <table.Row
      key={row.id}
      row={row}
      render={
        <Link
          from="/$workspaceSlug"
          to="/$workspaceSlug/clients/$clientId"
          params={{ clientId: row.original.id }}
        />
      }
    />
  );

  return (
    <table.AppTable>
      <table.Content
        label="Clients"
        columns={`repeat(${columns.length - 1}, 1fr) auto`}
      >
        <table.Header />
        {clients.some((client) => client.archivedAt != null) ? (
          <>
            <table.Group label="Active">
              {() =>
                table
                  .getRowModel()
                  .rows.filter((row) => row.original.archivedAt == null)
                  .map(renderRow)
              }
            </table.Group>
            <table.Group label="Archived">
              {() =>
                table
                  .getRowModel()
                  .rows.filter((row) => row.original.archivedAt != null)
                  .map(renderRow)
              }
            </table.Group>
          </>
        ) : (
          <table.Body>
            {() => table.getRowModel().rows.map(renderRow)}
          </table.Body>
        )}
      </table.Content>
    </table.AppTable>
  );
}
