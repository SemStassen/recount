import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

import { RetainerFirstDay } from "#budget";

describe("Retainer first day", () => {
  it("accepts the first day of a month", () => {
    expect(Schema.is(RetainerFirstDay)("2026-11-01")).toBe(true);
  });

  it("refuses a day in the middle of a month", () => {
    expect(Schema.is(RetainerFirstDay)("2026-11-15")).toBe(false);
  });

  it("refuses a month before 2000", () => {
    expect(Schema.is(RetainerFirstDay)("1999-12-01")).toBe(false);
  });
});
