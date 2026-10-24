import type { Weekday } from "@recount/kernel";
import { DateTime, Schema } from "effect";

import { weekdayIndex } from "#lib/utils/date-time.ts";

export const ReportPeriod = Schema.Literals(["week", "month"]);

export type ReportPeriod = typeof ReportPeriod.Type;

export const ReportGrouping = Schema.Literals([
  "project",
  "client",
  "activity",
]);

export type ReportGrouping = typeof ReportGrouping.Type;

export const ReportDate = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u)
);

export interface ReportRange {
  readonly start: DateTime.Zoned;
  readonly end: DateTime.Zoned;
}

export function reportRange(
  day: DateTime.Zoned,
  period: ReportPeriod,
  weekStartsOn: Weekday
): ReportRange {
  const start =
    period === "week"
      ? DateTime.startOf(day, "week", {
          weekStartsOn: weekdayIndex[weekStartsOn],
        })
      : DateTime.startOf(day, "month");

  // Normalize after calendar addition: a skipped midnight must not carry into the next start.
  const end = DateTime.startOf(
    DateTime.add(start, period === "week" ? { weeks: 1 } : { months: 1 }),
    "day"
  );

  return { start, end };
}

export function shiftReportRange(
  range: ReportRange,
  period: ReportPeriod,
  weekStartsOn: Weekday,
  steps: number
): ReportRange {
  return reportRange(
    DateTime.add(
      range.start,
      period === "week" ? { weeks: steps } : { months: steps }
    ),
    period,
    weekStartsOn
  );
}

export function formatReportRange(range: ReportRange, period: ReportPeriod) {
  if (period === "month") {
    return DateTime.format(range.start, { month: "long", year: "numeric" });
  }

  const lastDay = DateTime.subtract(range.end, { days: 1 });

  return `${DateTime.format(range.start, { month: "short", day: "numeric" })} – ${DateTime.format(lastDay, { month: "short", day: "numeric", year: "numeric" })}`;
}
