import { describe, expect, it } from "@effect/vitest";
import { DateTime, Duration } from "effect";

import {
  formatDuration,
  formatTimeWithMinutes,
  formatUtcOffset,
} from "./date-time-format.ts";

describe("clock labels", () => {
  it("disambiguates repeated times without changing ordinary clock labels", () => {
    const first = DateTime.makeZonedUnsafe("2026-10-25T00:45:00Z", {
      timeZone: "Europe/Amsterdam",
    });

    const second = DateTime.makeZonedUnsafe("2026-10-25T01:45:00Z", {
      timeZone: "Europe/Amsterdam",
    });

    const ordinary = DateTime.makeZonedUnsafe("2026-10-25T08:00:00Z", {
      timeZone: "Europe/Amsterdam",
    });

    expect(formatTimeWithMinutes(first)).toContain("UTC+2");
    expect(formatTimeWithMinutes(first)).not.toContain("UTC+02:00");
    expect(formatTimeWithMinutes(second)).toContain("UTC+1");
    expect(formatTimeWithMinutes(ordinary)).not.toContain("UTC");
  });

  it.each([
    ["+05:30", "UTC+5:30"],
    ["-03:30", "UTC-3:30"],
    ["-00:30", "UTC-0:30"],
    ["+00:00", "UTC+0"],
  ])("formats %s as %s", (offset, expected) => {
    expect(formatUtcOffset(offset)).toBe(expected);
  });
});

describe("elapsed duration labels", () => {
  it.each([
    [0, "0min"],
    [15, "15min"],
    [60, "1h"],
    [90, "1h 30min"],
    [24 * 60, "24h"],
    [25 * 60, "25h"],
    [26 * 60 + 15, "26h 15min"],
    [8 * 24 * 60 + 15, "192h 15min"],
  ])("formats %i elapsed minutes as %s", (minutes, expected) => {
    const start = DateTime.makeUnsafe("2026-10-24T22:00:00Z");
    const end = DateTime.addDuration(start, Duration.minutes(minutes));

    expect(formatDuration(start, end)).toBe(expected);
  });
});
