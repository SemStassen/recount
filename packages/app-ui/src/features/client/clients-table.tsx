import { effectiveHourlyRate } from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import type { ClientId } from "@recount/kernel";
import { MenuItem } from "@recount/ui/menu";
import { Link } from "@tanstack/react-router";
import { BigDecimal, Option } from "effect";
import type { Array } from "effect";

import { getViewableBillingQuery } from "#atoms/billing.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { usePendingRows } from "#hooks/use-pending-rows.ts";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { deleteClientDialogHandle } from "./delete-client-dialog.tsx";
import { useClientArchive } from "./use-client-archive.ts";

const columnHelper = createAppColumnHelper<
  Client & { hourlyRate: HourlyRateAmount | null }
>();

interface ClientsTableProps {
  clients: Array.NonEmptyReadonlyArray<Client>;
}

export function ClientsTable({ clients }: ClientsTableProps) {
  const billing = useWorkspaceAtomSuspense(getViewableBillingQuery);
  const { archive, unarchive } = useClientArchive();
  const { isRowPending, runForRow } = usePendingRows<ClientId>();

  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: "Client",
      sortFn: "text",
    }),
    ...Option.match(billing, {
      onNone: () => [],
      onSome: ({ settings }) => {
        const moneyFormat = makeMoneyFormat(settings.currency);

        return [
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
        ];
      },
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: ({ cell, row }) => (
        <cell.MenuCell label={`Actions for ${row.original.name}`}>
          {row.original.archivedAt == null ? (
            <MenuItem
              disabled={isRowPending(row.original.id)}
              onClick={() => {
                void runForRow(row.original.id, archive);
              }}
            >
              Archive
            </MenuItem>
          ) : (
            <MenuItem
              disabled={isRowPending(row.original.id)}
              onClick={() => {
                void runForRow(row.original.id, unarchive);
              }}
            >
              Unarchive
            </MenuItem>
          )}
          <MenuItem
            onClick={() => {
              deleteClientDialogHandle.openWithPayload(row.original.id);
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
        hourlyRate: Option.match(billing, {
          onNone: () => null,
          onSome: ({ hourlyRates }) =>
            effectiveHourlyRate(hourlyRates, {
              projectId: null,
              clientId: client.id,
            }),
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
        <table.Body
          rows={() => table.getRowModel().rows}
          groups={["Active", "Archived"]}
          groupBy={(client) =>
            client.archivedAt == null ? "Active" : "Archived"
          }
        >
          {(row) => (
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
          )}
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}
