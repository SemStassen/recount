import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { Array, DateTime, Duration, Order } from "effect";

import { resolveClassification } from "./report-catalog.ts";
import type { ReportCatalog } from "./report-catalog.ts";

const HEADER = [
  "Start",
  "Stop",
  "Hours",
  "Project",
  "Client",
  "Activity",
  "Billable",
];

/**
 * One row per Completed Time Entry, oldest first. Start and Stop are local `YYYY-MM-DD HH:mm` in
 * `zone`, which spreadsheets read as date-times; Hours are decimal for summing.
 */
export function timeEntriesCsv(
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
    const { project, client, activity, isBillable } = resolveClassification(
      catalog,
      entry
    );

    return [
      localDateTime(entry.startedAt),
      localDateTime(entry.stoppedAt),
      Duration.toHours(
        DateTime.distance(entry.startedAt, entry.stoppedAt)
      ).toFixed(2),
      project?.name ?? "",
      client?.name ?? "",
      activity?.name ?? "",
      isBillable ? "Yes" : "No",
    ];
  });

  // RFC 4180 uses CRLF line breaks.
  return [HEADER, ...rows]
    .map((row) => row.map(csvField).join(","))
    .join("\r\n");
}

function csvField(value: string) {
  // Spreadsheets evaluate cells starting with these characters as formulas.
  const text = /^[=+\-@\t\r]/u.test(value) ? `'${value}` : value;

  return /[",\r\n]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
