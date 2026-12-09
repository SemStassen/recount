import { describe, expect, it } from "@effect/vitest";

import { calendarDateRangeOverlapDays } from "../src/calendar-date-range.ts";
import {
  CalendarMonth,
  calendarMonthToDateRange,
} from "../src/calendar-month.ts";
import { CalendarDate } from "../src/primitives.ts";

describe("calendar date range overlap", () => {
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
