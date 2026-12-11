import { describe, expect, it } from "@effect/vitest";
import { DateTime, Option, Schema } from "effect";

import * as TimeRange from "./time-range.ts";

const atHour = (hour: number) =>
  DateTime.makeUnsafe(Date.UTC(2026, 10, 22, hour));

describe("TimeRange schema", () => {
  it("states its rule in the JSON Schema that tool schemas are built from", () => {
    const { schema } = Schema.toJsonSchemaDocument(
      Schema.toCodecJson(TimeRange.Schema)
    );

    expect(schema.description).toContain("end must be at or after start");
  });

  it.each([
    ["a forward range", { start: atHour(9), end: atHour(10) }],
    ["an empty range", { start: atHour(9), end: atHour(9) }],
  ])("accepts %s", (_, value) => {
    expect(Option.isSome(TimeRange.Schema.makeOption(value))).toBe(true);
  });

  it("refuses an end before the start", () => {
    expect(
      Option.isNone(
        TimeRange.Schema.makeOption({ start: atHour(10), end: atHour(9) })
      )
    ).toBe(true);
  });

  it("keeps the check when decoded from database dates", () => {
    const nine = DateTime.toDate(atHour(9));
    const ten = DateTime.toDate(atHour(10));

    expect(
      Option.isSome(
        Schema.decodeOption(TimeRange.FromDate)({ start: nine, end: ten })
      )
    ).toBe(true);
    expect(
      Option.isNone(
        Schema.decodeOption(TimeRange.FromDate)({ start: ten, end: nine })
      )
    ).toBe(true);
  });
});

describe("comparing time ranges", () => {
  it.each([
    ["ranges that share an hour", { start: atHour(10), end: atHour(12) }, true],
    ["ranges that only touch", { start: atHour(11), end: atHour(12) }, false],
    ["an empty range inside", { start: atHour(10), end: atHour(10) }, false],
  ])("overlap for %s is %s", (_, other, expected) => {
    expect(
      TimeRange.overlaps({ start: atHour(9), end: atHour(11) }, other)
    ).toBe(expected);
  });

  it("contains its start and not its end", () => {
    const range = { start: atHour(9), end: atHour(10) };

    expect(TimeRange.contains(range, atHour(9))).toBe(true);
    expect(TimeRange.contains(range, atHour(10))).toBe(false);
  });
});

describe("subtracting time ranges", () => {
  it("keeps the parts on both sides of a range inside", () => {
    expect(
      TimeRange.subtract({ start: atHour(9), end: atHour(17) }, [
        { start: atHour(12), end: atHour(13) },
      ])
    ).toStrictEqual([
      { start: atHour(9), end: atHour(12) },
      { start: atHour(13), end: atHour(17) },
    ]);
  });

  it("keeps a range that another only touches", () => {
    expect(
      TimeRange.subtract({ start: atHour(9), end: atHour(12) }, [
        { start: atHour(12), end: atHour(13) },
      ])
    ).toStrictEqual([{ start: atHour(9), end: atHour(12) }]);
  });

  it("does not split at an empty range inside", () => {
    expect(
      TimeRange.subtract({ start: atHour(9), end: atHour(17) }, [
        { start: atHour(12), end: atHour(12) },
      ])
    ).toStrictEqual([{ start: atHour(9), end: atHour(17) }]);
  });

  it("leaves nothing of an empty range", () => {
    expect(
      TimeRange.subtract({ start: atHour(9), end: atHour(9) }, [])
    ).toStrictEqual([]);
  });

  it("leaves nothing of a covered range", () => {
    expect(
      TimeRange.subtract({ start: atHour(10), end: atHour(11) }, [
        { start: atHour(9), end: atHour(12) },
      ])
    ).toStrictEqual([]);
  });
});
