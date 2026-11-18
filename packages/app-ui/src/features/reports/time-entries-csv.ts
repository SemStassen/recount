import type { TimeEntry } from "@recount/domain/time-entry";
import { Array, BigDecimal, DateTime, Duration, Option, Order } from "effect";

import { makeMoneyFormat } from "#lib/money-format.ts";

import type { ReportCatalog } from "./report-catalog.ts";

export function formatTimeEntriesCsv(
  timeEntries: ReadonlyArray<TimeEntry>,
  catalog: ReportCatalog,
  zone: DateTime.TimeZone
): string {
  const localDateTime = (instant: DateTime.Utc) =>
    DateTime.formatIsoOffset(DateTime.setZone(instant, zone))
      .slice(0, 16)
      .replace("T", " ");

  const moneyFormat = Option.map(catalog.currency, makeMoneyFormat);

  const rows = Array.sort(
    timeEntries,
    Order.mapInput(DateTime.Order, (entry: TimeEntry) => entry.startedAt)
  ).map((entry) => {
    const {
      workspaceMember,
      project,
      client,
      activity,
      isBillable,
      duration,
      hourlyRate,
      billableAmount,
    } = catalog.classify({
      ...entry,
      entryDuration: DateTime.distance(entry.startedAt, entry.stoppedAt),
      entryCount: 1,
    });

    return [
      ...(catalog.seesWhoLogged ? [workspaceMember?.username ?? ""] : []),
      localDateTime(entry.startedAt),
      localDateTime(entry.stoppedAt),
      Duration.toHours(duration).toFixed(2),
      project?.name ?? "",
      client?.name ?? "",
      activity?.name ?? "",
      isBillable ? "Yes" : "No",
      ...Option.match(moneyFormat, {
        onNone: () => [],
        onSome: ({ formatDecimal }) => [
          hourlyRate === null ? "" : BigDecimal.format(hourlyRate),
          hourlyRate === null ? "" : formatDecimal(billableAmount),
        ],
      }),
    ];
  });

  return [
    [
      ...(catalog.seesWhoLogged ? ["Member"] : []),
      "Start",
      "Stop",
      "Hours",
      "Project",
      "Client",
      "Activity",
      "Billable",
      ...Option.match(catalog.currency, {
        onNone: () => [],
        onSome: (currency) => [`Rate (${currency})`, `Amount (${currency})`],
      }),
    ],
    ...rows,
  ]
    .map((row) => row.map(csvField).join(","))
    .join("\r\n");
}

function csvField(value: string) {
  // Spreadsheets evaluate cells starting with these characters as formulas.
  const text = /^[=+\-@\t\r]/u.test(value) ? `'${value}` : value;

  return /[",\r\n]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
