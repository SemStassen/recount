import { describe, expect, it } from "@effect/vitest";
import { DateTime, Option, Schema } from "effect";

import {
  subtractTimeRanges,
  TimeRange,
  TimeRangeFromMillis,
} from "./time-range.ts";

const at = (hour: number) => DateTime.makeUnsafe(Date.UTC(2026, 10, 22, hour));

const range = (start: number, end: number) => ({
  start: at(start),
  end: at(end),
});

describe(TimeRange, () => {
  it.each([
    ["a forward range", range(9, 10)],
    ["an empty range", range(9, 9)],
  ])("accepts %s", (_name, value) => {
    expect(Option.isSome(TimeRange.makeOption(value))).toBe(true);
  });

  it("refuses an end before the start", () => {
    expect(Option.isNone(TimeRange.makeOption(range(10, 9)))).toBe(true);
  });

  it("refuses an end before the start from epoch milliseconds too", () => {
    const decoded = Schema.decodeOption(TimeRangeFromMillis)({
      start: at(10).epochMilliseconds,
      end: at(9).epochMilliseconds,
    });

    expect(Option.isNone(decoded)).toBe(true);
  });
});

describe("subtracting time ranges", () => {
  it("keeps the parts on both sides of a range inside", () => {
    expect(subtractTimeRanges(range(9, 17), [range(12, 13)])).toStrictEqual([
      range(9, 12),
      range(13, 17),
    ]);
  });

  it("keeps a range that another only touches", () => {
    expect(subtractTimeRanges(range(9, 12), [range(12, 13)])).toStrictEqual([
      range(9, 12),
    ]);
  });

  it("does not split at an empty range inside", () => {
    expect(subtractTimeRanges(range(9, 17), [range(12, 12)])).toStrictEqual([
      range(9, 17),
    ]);
  });

  it("leaves nothing of an empty range", () => {
    expect(subtractTimeRanges(range(9, 9), [])).toStrictEqual([]);
  });

  it("leaves nothing of a covered range", () => {
    expect(subtractTimeRanges(range(10, 11), [range(9, 12)])).toStrictEqual([]);
  });
});
