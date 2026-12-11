import { Array, DateTime, Function, Option, Schema as S } from "effect";

import type * as CalendarDateRange from "./calendar-date-range.ts";
import * as CalendarDate from "./calendar-date.ts";

export const Schema = S.String.check(
  S.isPattern(/^\d{4}-(?:0[1-9]|1[0-2])$/u),
  S.makeFilter((value) => !value.startsWith("0000"), {
    message: "Expected a month such as 2026-11",
  })
).pipe(S.brand("CalendarMonth"));

export type CalendarMonth = typeof Schema.Type;

export function make(value: string): CalendarMonth {
  return Schema.make(value);
}

export function fromDate(day: CalendarDate.CalendarDate): CalendarMonth {
  return make(day.slice(0, 7));
}

export function inZone(
  instant: DateTime.DateTime,
  timeZone: DateTime.TimeZone
): CalendarMonth {
  return fromDate(CalendarDate.inZone(instant, timeZone));
}

export function toDateRange(
  self: CalendarMonth
): CalendarDateRange.CalendarDateRange {
  const monthStart = DateTime.makeUnsafe(`${self}-01`);

  return {
    firstDay: CalendarDate.make(`${self}-01`),
    lastDay: CalendarDate.make(
      DateTime.formatIsoDateUtc(DateTime.endOf(monthStart, "month"))
    ),
  };
}

export const addMonths: {
  (months: number): (self: CalendarMonth) => CalendarMonth;
  (self: CalendarMonth, months: number): CalendarMonth;
} = Function.dual(2, (self: CalendarMonth, months: number): CalendarMonth => {
  const shifted = DateTime.add(DateTime.makeUnsafe(`${self}-01`), { months });

  return make(DateTime.formatIsoDateUtc(shifted).slice(0, 7));
});

export function inclusive(
  firstMonth: CalendarMonth,
  lastMonth: CalendarMonth
): ReadonlyArray<CalendarMonth> {
  return Array.unfold(
    firstMonth <= lastMonth ? Option.some(firstMonth) : Option.none(),
    (current) =>
      Option.map(current, (month) => [
        month,
        month < lastMonth ? Option.some(addMonths(month, 1)) : Option.none(),
      ])
  );
}
