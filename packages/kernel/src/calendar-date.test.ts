import { describe, expect, it } from "@effect/vitest";
import { DateTime, Order, Schema } from "effect";

import * as CalendarDate from "./calendar-date.ts";

describe("CalendarDate schema", () => {
  it.each(["2026-11-01", "2024-02-29", "0999-01-01"])("accepts %s", (value) => {
    expect(Schema.is(CalendarDate.Schema)(value)).toBe(true);
  });

  it.each([
    "2026-02-29",
    "2026-02-30",
    "2026-13-01",
    "2026-1-01",
    " 2026-11-01",
    "+002026-11-01",
    "2026-11-01T00:00:00Z",
  ])("rejects %s", (value) => {
    expect(Schema.is(CalendarDate.Schema)(value)).toBe(false);
  });
});

describe("CalendarDate.inZone", () => {
  it("gives the day in the zone, which can differ from the UTC day", () => {
    const instant = DateTime.makeUnsafe("2026-11-14T23:30:00Z");

    expect(
      CalendarDate.inZone(instant, DateTime.zoneMakeNamedUnsafe("UTC"))
    ).toBe("2026-11-14");
    expect(
      CalendarDate.inZone(
        instant,
        DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam")
      )
    ).toBe("2026-11-15");
  });
});

describe("CalendarDate.addDays", () => {
  it("shifts across month, year, and leap-year boundaries in both data-first and pipeable forms", () => {
    expect(CalendarDate.addDays(CalendarDate.make("2026-03-01"), -1)).toBe(
      "2026-02-28"
    );
    expect(CalendarDate.addDays(CalendarDate.make("2024-03-01"), -1)).toBe(
      "2024-02-29"
    );
    expect(CalendarDate.addDays(CalendarDate.make("2026-12-31"), 1)).toBe(
      "2027-01-01"
    );
    expect(CalendarDate.addDays(-1)(CalendarDate.make("2026-01-01"))).toBe(
      "2025-12-31"
    );
  });
});

describe("CalendarDate.Order", () => {
  it("orders dates chronologically", () => {
    const earlier = CalendarDate.make("2026-02-28");
    const later = CalendarDate.make("2026-03-01");

    expect(Order.isLessThan(CalendarDate.Order)(earlier, later)).toBe(true);
    expect(Order.isLessThan(CalendarDate.Order)(later, earlier)).toBe(false);
  });
});
