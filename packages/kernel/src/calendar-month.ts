import { Array, DateTime, Option } from "effect";

import type { CalendarDateRange } from "./calendar-date-range.ts";
import { CalendarDate, CalendarMonth } from "./primitives.ts";

export function calendarMonthFromDate(day: CalendarDate): CalendarMonth {
  return CalendarMonth.make(day.slice(0, 7));
}

export function calendarMonthInZone(
  instant: DateTime.DateTime,
  timeZone: DateTime.TimeZone
): CalendarMonth {
  return calendarMonthFromDate(
    CalendarDate.make(
      DateTime.formatIsoDate(DateTime.setZone(instant, timeZone))
    )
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
  return Array.unfold(firstMonth, (month) => {
    if (month > lastMonth) {
      return Option.none();
    }

    return Option.some([month, addCalendarMonths(month, 1)] as const);
  });
}
