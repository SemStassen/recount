import { describe, expect, it } from "@effect/vitest";
import { DateTime, Option, Schema } from "effect";

import {
  subtractTimeRanges,
  timeRangeContains,
  TimeRange,
  TimeRangeFromDate,
  TimeRangeFromMillis,
  timeRangesOverlap,
} from "./time-range.ts";

const at = (hour: number) => DateTime.makeUnsafe(Date.UTC(2026, 10, 22, hour));

describe(TimeRange, () => {
  it("states its rule in the JSON Schema that tool schemas are built from", () => {
    const { schema } = Schema.toJsonSchemaDocument(
      Schema.toCodecJson(TimeRange)
    );

    expect(schema.description).toContain("end must be at or after start");
  });

  it.each([
    ["a forward range", { start: at(9), end: at(10) }],
    ["an empty range", { start: at(9), end: at(9) }],
  ])("accepts %s", (_name, value) => {
    expect(Option.isSome(TimeRange.makeOption(value))).toBe(true);
  });

  it("refuses an end before the start", () => {
    expect(
      Option.isNone(TimeRange.makeOption({ start: at(10), end: at(9) }))
    ).toBe(true);
  });

  it.each([
    [
      "epoch milliseconds",
      (start: DateTime.Utc, end: DateTime.Utc) =>
        Schema.decodeOption(TimeRangeFromMillis)({
          start: start.epochMilliseconds,
          end: end.epochMilliseconds,
        }),
    ],
    [
      "Date",
      (start: DateTime.Utc, end: DateTime.Utc) =>
        Schema.decodeOption(TimeRangeFromDate)({
          start: DateTime.toDate(start),
          end: DateTime.toDate(end),
        }),
    ],
  ])("keeps the check when decoded from %s", (_name, decode) => {
    expect(Option.isSome(decode(at(9), at(10)))).toBe(true);
    expect(Option.isNone(decode(at(10), at(9)))).toBe(true);
  });
});

describe("comparing time ranges", () => {
  it.each([
    ["ranges that share an hour", { start: at(10), end: at(12) }, true],
    ["ranges that only touch", { start: at(11), end: at(12) }, false],
    ["an empty range inside", { start: at(10), end: at(10) }, false],
  ])("overlap for %s is %s", (_name, other, expected) => {
    expect(timeRangesOverlap({ start: at(9), end: at(11) }, other)).toBe(
      expected
    );
  });

  it("contains its start and not its end", () => {
    const range = { start: at(9), end: at(10) };

    expect(timeRangeContains(range, at(9))).toBe(true);
    expect(timeRangeContains(range, at(10))).toBe(false);
  });
});

describe("subtracting time ranges", () => {
  it("keeps the parts on both sides of a range inside", () => {
    expect(
      subtractTimeRanges({ start: at(9), end: at(17) }, [
        { start: at(12), end: at(13) },
      ])
    ).toStrictEqual([
      { start: at(9), end: at(12) },
      { start: at(13), end: at(17) },
    ]);
  });

  it("keeps a range that another only touches", () => {
    expect(
      subtractTimeRanges({ start: at(9), end: at(12) }, [
        { start: at(12), end: at(13) },
      ])
    ).toStrictEqual([{ start: at(9), end: at(12) }]);
  });

  it("does not split at an empty range inside", () => {
    expect(
      subtractTimeRanges({ start: at(9), end: at(17) }, [
        { start: at(12), end: at(12) },
      ])
    ).toStrictEqual([{ start: at(9), end: at(17) }]);
  });

  it("leaves nothing of an empty range", () => {
    expect(subtractTimeRanges({ start: at(9), end: at(9) }, [])).toStrictEqual(
      []
    );
  });

  it("leaves nothing of a covered range", () => {
    expect(
      subtractTimeRanges({ start: at(10), end: at(11) }, [
        { start: at(9), end: at(12) },
      ])
    ).toStrictEqual([]);
  });
});
