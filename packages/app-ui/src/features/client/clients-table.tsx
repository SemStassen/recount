import { useAtomValue } from "@effect/atom-react";
import { effectiveHourlyRateAt } from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import * as CalendarDate from "@recount/kernel/calendar-date";
import { Link } from "@tanstack/react-router";
import { BigDecimal, Option } from "effect";
import type { Array } from "effect";

import { ActionMenu } from "#action/action-menu.tsx";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";

import { clientActions } from "./client-actions.ts";

const columnHelper = createAppColumnHelper<
  Client & { hourlyRate: HourlyRateAmount | null }
>();

interface ClientsTableProps {
  clients: Array.NonEmptyReadonlyArray<Client>;
}

export function ClientsTable({ clients }: ClientsTableProps) {
  const { timeZone } = useWorkspace();
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const today = CalendarDate.inZone(nowUtc, timeZone);
  const billing = useWorkspaceQuerySuspense(getViewableBillingQuery);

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
      cell: ({ row }) => (
        <ActionMenu
          label={`Actions for ${row.original.name}`}
          actions={clientActions}
          subject={row.original}
        />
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
            effectiveHourlyRateAt(
              hourlyRates,
              {
                projectId: null,
                clientId: client.id,
              },
              today
            ),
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
