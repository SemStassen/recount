import { describe, expect, it } from "@effect/vitest";
import { DateTime, Option, Schema } from "effect";

import {
  subtractTimeRanges,
  TimeRange,
  TimeRangeFromMillis,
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
