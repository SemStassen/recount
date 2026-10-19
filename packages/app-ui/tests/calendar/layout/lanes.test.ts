import { DateTime } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { getCalendarLanes } from "../../../src/features/time-tracking/calendar/layout/calendar-lanes.ts";

const focusedDay = DateTime.makeZonedUnsafe("2026-10-25T00:00:00", {
  timeZone: "Europe/Amsterdam",
  adjustForTimeZone: true,
});

describe("calendar lanes", () => {
  it.each([
    ["day", false, ["recorded"]],
    ["day", true, ["recorded", "suggested"]],
    ["week", false, Array.from({ length: 7 }, () => "recorded")],
    ["week", true, Array.from({ length: 7 }, () => "recorded")],
  ] as const)(
    "builds %s lanes with suggestion support %s",
    (view, hasWorkSuggestions, kinds) => {
      const lanes = getCalendarLanes(focusedDay, view, hasWorkSuggestions);
      expect(lanes.map((lane) => lane.kind)).toStrictEqual(kinds);
      expect(lanes.every((lane) => lane.day.zone === focusedDay.zone)).toBe(
        true
      );
    }
  );

  it("keeps suggestions beside the same focused day", () => {
    const lanes = getCalendarLanes(focusedDay, "day", true);
    expect(lanes.map((lane) => lane.day.epochMilliseconds)).toStrictEqual([
      focusedDay.epochMilliseconds,
      focusedDay.epochMilliseconds,
    ]);
  });
});
