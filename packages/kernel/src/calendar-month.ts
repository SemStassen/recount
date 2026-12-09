import { Array, DateTime, Option, Schema } from "effect";

import type { CalendarDateRange } from "./calendar-date-range.ts";
import { CalendarDate } from "./primitives.ts";

export const CalendarMonth = Schema.String.check(
  Schema.isPattern(/^\d{4}-(?:0[1-9]|1[0-2])$/u),
  Schema.makeFilter((value) => !value.startsWith("0000"), {
    message: "Expected a month such as 2026-11",
  })
).pipe(Schema.brand("CalendarMonth"));

export type CalendarMonth = typeof CalendarMonth.Type;

export function calendarMonthFromDate(day: CalendarDate): CalendarMonth {
  return CalendarMonth.make(day.slice(0, 7));
}

export function calendarMonthInZone(
  instant: DateTime.DateTime,
  timeZone: DateTime.TimeZone
): CalendarMonth {
  return CalendarMonth.make(
    DateTime.formatIsoDate(DateTime.setZone(instant, timeZone)).slice(0, 7)
  );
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

export function calendarMonthsInclusive(
  firstMonth: CalendarMonth,
  lastMonth: CalendarMonth
): ReadonlyArray<CalendarMonth> {
  return Array.unfold(
    firstMonth <= lastMonth ? Option.some(firstMonth) : Option.none(),
    (current) =>
      Option.map(current, (month) => [
        month,
        month < lastMonth
          ? Option.some(addCalendarMonths(month, 1))
          : Option.none(),
      ])
  );
}
