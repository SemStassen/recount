import { describe, expect, it } from "@effect/vitest";

import * as CalendarDateRange from "../src/calendar-date-range.ts";
import * as CalendarDate from "../src/calendar-date.ts";
import * as CalendarMonth from "../src/calendar-month.ts";

describe("calendar date range overlap", () => {
  it("counts overlapping days including leap-year February", () => {
    expect(
      CalendarDateRange.overlapDays(
        CalendarMonth.toDateRange(CalendarMonth.make("2024-02")),
        {
          firstDay: CalendarDate.make("2024-02-28"),
          lastDay: CalendarDate.make("2024-03-02"),
        }
      )
    ).toBe(2);
    expect(
      CalendarDateRange.overlapDays(
        CalendarMonth.toDateRange(CalendarMonth.make("2026-01")),
        CalendarMonth.toDateRange(CalendarMonth.make("2026-02"))
      )
    ).toBe(0);
  });
});
