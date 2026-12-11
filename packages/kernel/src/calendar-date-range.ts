import { DateTime, Duration, Function, Schema as S } from "effect";

import * as CalendarDate from "./calendar-date.ts";

export const Schema = S.Struct({
  firstDay: CalendarDate.Schema,
  lastDay: CalendarDate.Schema,
}).check(
  S.makeFilter(({ firstDay, lastDay }) =>
    firstDay <= lastDay
      ? true
      : {
          path: ["lastDay"],
          issue: "End the period on or after its first day",
        }
  )
);

export type CalendarDateRange = typeof Schema.Type;

export const overlapDays: {
  (that: CalendarDateRange): (self: CalendarDateRange) => number;
  (self: CalendarDateRange, that: CalendarDateRange): number;
} = Function.dual(
  2,
  (self: CalendarDateRange, that: CalendarDateRange): number => {
    const firstDay =
      self.firstDay > that.firstDay ? self.firstDay : that.firstDay;

    const lastDay = self.lastDay < that.lastDay ? self.lastDay : that.lastDay;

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
);
