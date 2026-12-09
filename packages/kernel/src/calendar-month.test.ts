import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

import { CalendarMonth, calendarMonthsInclusive } from "./calendar-month.ts";

describe("CalendarMonth schema", () => {
  it.each(["2026-11", "2024-02", "0999-01"])("accepts %s", (value) => {
    expect(Schema.is(CalendarMonth)(value)).toBe(true);
  });

  it.each(["2026-00", "2026-13", "0000-01", "2026-11-01", "2026-1"])(
    "rejects %s",
    (value) => {
      expect(Schema.is(CalendarMonth)(value)).toBe(false);
    }
  );
});

describe(calendarMonthsInclusive, () => {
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
});
