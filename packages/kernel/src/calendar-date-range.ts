import { DateTime, Duration, Schema } from "effect";

import { CalendarDate } from "./primitives.ts";

export const CalendarDateRange = Schema.Struct({
  firstDay: CalendarDate,
  lastDay: CalendarDate,
}).check(
  Schema.makeFilter(({ firstDay, lastDay }) =>
    firstDay <= lastDay
      ? true
      : {
          path: ["lastDay"],
          issue: "End the period on or after its first day",
        }
  )
);

export type CalendarDateRange = typeof CalendarDateRange.Type;

export function calendarDateRangeOverlapDays(
  a: CalendarDateRange,
  b: CalendarDateRange
): number {
  const firstDay = a.firstDay > b.firstDay ? a.firstDay : b.firstDay;
  const lastDay = a.lastDay < b.lastDay ? a.lastDay : b.lastDay;

  if (firstDay > lastDay) {
    return 0;
  }

  return (
    Duration.toDays(
      DateTime.distance(
        DateTime.makeUnsafe(firstDay),
        DateTime.makeUnsafe(lastDay)
      )
    ) + 1
  );
}
