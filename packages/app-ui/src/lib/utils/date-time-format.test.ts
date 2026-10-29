import { DateTime, Duration } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  formatDuration,
  formatTimeWithMinutes,
  formatUtcOffset,
  formatWallClock,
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

    expect(formatTimeWithMinutes(first, "24h")).toContain("UTC+2");
    expect(formatTimeWithMinutes(first, "24h")).not.toContain("UTC+02:00");
    expect(formatTimeWithMinutes(second, "24h")).toContain("UTC+1");
    expect(formatTimeWithMinutes(ordinary, "24h")).not.toContain("UTC");
  });

  it("follows the chosen clock format", () => {
    const afternoon = DateTime.makeZonedUnsafe("2026-10-25T13:05:00Z", {
      timeZone: "UTC",
    });

    expect(formatTimeWithMinutes(afternoon, "12h")).toMatch(/^1:05\spm$/u);
    expect(formatTimeWithMinutes(afternoon, "24h")).toBe("13:05");
  });

  it.each([
    [0, 0, "12h", /^12\sam$/u],
    [13, 0, "12h", /^1\spm$/u],
    [2, 30, "12h", /^2:30\sam$/u],
    [0, 0, "24h", /^00:00$/u],
    [13, 0, "24h", /^13:00$/u],
    [2, 30, "24h", /^02:30$/u],
  ] as const)(
    "formats wall clock %i:%i on the %s clock",
    (hour, minute, clockFormat, expected) => {
      expect(formatWallClock(hour, minute, clockFormat)).toMatch(expected);
    }
  );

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
    expect(formatDuration(Duration.minutes(minutes))).toBe(expected);
  });
});
