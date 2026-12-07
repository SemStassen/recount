import { Array, DateTime, Duration, Option, Schema } from "effect";

import { CalendarDate, CalendarMonth } from "./primitives.ts";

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

export function calendarMonthFromDate(day: CalendarDate): CalendarMonth {
  return CalendarMonth.make(day.slice(0, 7));
}

export function calendarMonthToDateRange(
  month: CalendarMonth
): CalendarDateRange {
  const monthStart = DateTime.makeUnsafe(`${month}-01`);

  return {
    firstDay: CalendarDate.make(`${month}-01`),
    lastDay: CalendarDate.make(
      DateTime.formatIsoDateUtc(DateTime.endOf(monthStart, "month"))
    ),
  };
}

export function addCalendarMonths(
  month: CalendarMonth,
  months: number
): CalendarMonth {
  const shifted = DateTime.add(DateTime.makeUnsafe(`${month}-01`), { months });

  return CalendarMonth.make(DateTime.formatIsoDateUtc(shifted).slice(0, 7));
}

export function calendarMonthsBetween(
  firstMonth: CalendarMonth,
  lastMonth: CalendarMonth
): ReadonlyArray<CalendarMonth> {
  return Array.unfold(firstMonth, (month) => {
    if (month > lastMonth) {
      return Option.none();
    }

    return Option.some([month, addCalendarMonths(month, 1)] as const);
  });
}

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
