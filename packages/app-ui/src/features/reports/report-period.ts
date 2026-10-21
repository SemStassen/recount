import { DateTime, Schema } from "effect";

export const ReportPeriod = Schema.Literals(["week", "month"]);

export type ReportPeriod = typeof ReportPeriod.Type;

export const ReportGrouping = Schema.Literals([
  "project",
  "client",
  "activity",
]);

export type ReportGrouping = typeof ReportGrouping.Type;

/** A local date such as `2026-10-21`, without a zone. */
export const ReportDate = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u)
);

/** The local days a report covers, from `start` up to but not including `end`. */
export interface ReportRange {
  readonly start: DateTime.Zoned;
  readonly end: DateTime.Zoned;
}

/** The week (starting Monday, like the calendar) or month that contains `day`. */
export function reportRange(
  day: DateTime.Zoned,
  period: ReportPeriod
): ReportRange {
  const start =
    period === "week"
      ? DateTime.startOf(day, "week", { weekStartsOn: 1 })
      : DateTime.startOf(day, "month");

  // Normalize after calendar addition: a skipped midnight must not carry into the next start.
  const end = DateTime.startOf(
    DateTime.add(start, period === "week" ? { weeks: 1 } : { months: 1 }),
    "day"
  );

  return { start, end };
}

/** The range `steps` periods before or after this one. */
export function shiftReportRange(
  range: ReportRange,
  period: ReportPeriod,
  steps: number
): ReportRange {
  return reportRange(
    DateTime.add(
      range.start,
      period === "week" ? { weeks: steps } : { months: steps }
    ),
    period
  );
}

export function formatReportRange(range: ReportRange, period: ReportPeriod) {
  if (period === "month") {
    return DateTime.format(range.start, { month: "long", year: "numeric" });
  }

  const lastDay = DateTime.subtract(range.end, { days: 1 });

  return `${DateTime.format(range.start, { month: "short", day: "numeric" })} – ${DateTime.format(lastDay, { month: "short", day: "numeric", year: "numeric" })}`;
}
