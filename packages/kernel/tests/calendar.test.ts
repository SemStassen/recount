import { describe, expect, it } from "@effect/vitest";

import { calendarDateRangeOverlapDays } from "../src/calendar-date-range.ts";
import {
  calendarMonthsInclusive,
  calendarMonthToDateRange,
} from "../src/calendar-month.ts";
import { CalendarDate, CalendarMonth } from "../src/primitives.ts";

describe("calendar months and date ranges", () => {
  it("enumerates months inclusively up to 9999-12 without overflowing", () => {
    expect(
      calendarMonthsInclusive(
        CalendarMonth.make("9999-11"),
        CalendarMonth.make("9999-12")
      )
    ).toStrictEqual(["9999-11", "9999-12"]);
    expect(
      calendarMonthsInclusive(
        CalendarMonth.make("2026-12"),
        CalendarMonth.make("2026-11")
      )
    ).toStrictEqual([]);
  });

  it("counts overlapping days including leap-year February", () => {
    expect(
      calendarDateRangeOverlapDays(
        calendarMonthToDateRange(CalendarMonth.make("2024-02")),
        {
          firstDay: CalendarDate.make("2024-02-28"),
          lastDay: CalendarDate.make("2024-03-02"),
        }
      )
    ).toBe(2);
    expect(
      calendarDateRangeOverlapDays(
        calendarMonthToDateRange(CalendarMonth.make("2026-01")),
        calendarMonthToDateRange(CalendarMonth.make("2026-02"))
      )
    ).toBe(0);
  });
});
