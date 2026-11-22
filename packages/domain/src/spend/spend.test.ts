import { describe, expect, it } from "@effect/vitest";
import { CalendarDate } from "@recount/kernel";
import { Option, Schema } from "effect";

import { Spend, SpendPatch } from "./spend.ts";

const firstOfOctober = CalendarDate.make("2026-10-01");

const lastOfOctober = CalendarDate.make("2026-10-31");

describe("Spend period", () => {
  it("states its rule in the JSON Schema that tool schemas are built from", () => {
    const { schema } = Schema.toJsonSchemaDocument(
      Schema.toCodecJson(Spend.fields.period)
    );

    expect(schema.description).toContain(
      "lastDay must be on or after firstDay"
    );
  });

  it.each([
    ["one day", { firstDay: firstOfOctober, lastDay: firstOfOctober }],
    ["a month", { firstDay: firstOfOctober, lastDay: lastOfOctober }],
  ])("accepts %s", (_name, period) => {
    expect(Option.isSome(Spend.fields.period.makeOption(period))).toBe(true);
  });

  it("refuses a last day before the first, also in a Patch", () => {
    const backwards = { firstDay: lastOfOctober, lastDay: firstOfOctober };

    expect(Option.isNone(Spend.fields.period.makeOption(backwards))).toBe(true);
    expect(Option.isNone(SpendPatch.makeOption({ period: backwards }))).toBe(
      true
    );
  });
});
