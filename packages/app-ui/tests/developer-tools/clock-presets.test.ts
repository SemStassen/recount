import { DateTime } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { getNextOffsetTransitionPreset } from "../../src/components/developer-tools/clock-presets.ts";

describe("clock-change developer presets", () => {
  it("finds a forward transition that skips the final hour of a date", () => {
    const now = DateTime.makeZonedUnsafe("2026-10-09T12:00:00Z", {
      timeZone: "America/Nuuk",
    });

    const result = getNextOffsetTransitionPreset(now, "forward");

    expect(result && DateTime.formatIso(DateTime.toUtc(result))).toBe(
      "2027-03-28T01:15:00.000Z"
    );
  });

  it.each([
    ["backward", "2027-04-03T15:15:00.000Z"],
    ["forward", "2027-10-02T15:45:00.000Z"],
  ] as const)("finds a half-hour %s change", (direction, expected) => {
    const now = DateTime.makeZonedUnsafe("2026-10-09T12:00:00Z", {
      timeZone: "Australia/Lord_Howe",
    });

    const result = getNextOffsetTransitionPreset(now, direction);

    expect(result && DateTime.formatIso(DateTime.toUtc(result))).toBe(expected);
  });

  it("finds a backward transition in the final hour of a date", () => {
    const now = DateTime.makeZonedUnsafe("2026-10-09T12:00:00Z", {
      timeZone: "Africa/Cairo",
    });

    const result = getNextOffsetTransitionPreset(now, "backward");

    expect(result && DateTime.formatIso(DateTime.toUtc(result))).toBe(
      "2026-10-29T21:15:00.000Z"
    );
  });

  it.each([
    ["backward", "2026-10-25T01:15:00.000Z"],
    ["forward", "2027-03-28T01:15:00.000Z"],
  ] as const)("finds the next %s clock change", (direction, expected) => {
    const now = DateTime.makeZonedUnsafe("2026-10-09T12:00:00Z", {
      timeZone: "Europe/Amsterdam",
    });

    const result = getNextOffsetTransitionPreset(now, direction);
    expect(result && DateTime.formatIso(DateTime.toUtc(result))).toBe(expected);
  });

  it("skips a transition that has already happened today", () => {
    const now = DateTime.makeZonedUnsafe("2026-10-25T01:30:00Z", {
      timeZone: "Europe/Amsterdam",
    });

    const result = getNextOffsetTransitionPreset(now, "backward");
    expect(result && DateTime.toParts(result)).toMatchObject({
      year: 2027,
      month: 10,
      day: 31,
    });
  });

  it("returns no preset for zones without seasonal clock changes", () => {
    const now = DateTime.makeZonedUnsafe("2026-10-09T12:00:00Z", {
      timeZone: "UTC",
    });

    expect(getNextOffsetTransitionPreset(now, "backward")).toBeNull();
    expect(getNextOffsetTransitionPreset(now, "forward")).toBeNull();
  });

  it("returns no preset for fixed-offset zones", () => {
    const now = DateTime.makeZonedUnsafe("2026-10-09T12:00:00Z", {
      timeZone: "+01:00",
    });

    expect(getNextOffsetTransitionPreset(now, "backward")).toBeNull();
    expect(getNextOffsetTransitionPreset(now, "forward")).toBeNull();
  });
});
