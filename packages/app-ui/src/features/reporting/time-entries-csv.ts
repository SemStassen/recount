import { billableAmount } from "@recount/domain/billing";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { Array, BigDecimal, DateTime, Duration, Order } from "effect";

import { formatMoneyDecimal } from "#lib/utils/money-format.ts";

import type { ReportCatalog } from "./report-catalog.ts";

export function formatTimeEntriesCsv(
  timeEntries: ReadonlyArray<CompletedTimeEntry>,
  catalog: ReportCatalog,
  zone: DateTime.TimeZone
): string {
  const localDateTime = (instant: DateTime.Utc) =>
    DateTime.formatIsoOffset(DateTime.setZone(instant, zone))
      .slice(0, 16)
      .replace("T", " ");

  const rows = Array.sort(
    timeEntries,
    Order.mapInput(
      DateTime.Order,
      (entry: CompletedTimeEntry) => entry.startedAt
    )
  ).map((entry) => {
    const { project, client, activity, isBillable, hourlyRate } =
      catalog.classify(entry);

    const duration = DateTime.distance(entry.startedAt, entry.stoppedAt);
    const billableRate = isBillable ? hourlyRate : null;

    return [
      localDateTime(entry.startedAt),
      localDateTime(entry.stoppedAt),
      Duration.toHours(duration).toFixed(2),
      project?.name ?? "",
      client?.name ?? "",
      activity?.name ?? "",
      isBillable ? "Yes" : "No",
      // The rate is exact; only the amount rounds to the currency.
      billableRate === null ? "" : BigDecimal.format(billableRate),
      billableRate === null
        ? ""
        : formatMoneyDecimal(
            billableAmount(duration, billableRate),
            catalog.currency
          ),
    ];
  });

  return [
    [
      "Start",
      "Stop",
      "Hours",
      "Project",
      "Client",
      "Activity",
      "Billable",
      `Rate (${catalog.currency})`,
      `Amount (${catalog.currency})`,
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
