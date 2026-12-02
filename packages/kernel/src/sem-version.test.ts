import { describe, expect, it } from "@effect/vitest";
import { Order, Schema } from "effect";

import {
  SemVersion,
  SemVersionFromString,
  semVersionOrder,
} from "./sem-version.ts";

describe("SemVersion schema", () => {
  it("decodes and encodes major.minor.patch strings", () => {
    const version = Schema.decodeSync(SemVersionFromString)("0.4.10");

    expect(version).toStrictEqual({ major: 0, minor: 4, patch: 10 });
    expect(Schema.encodeSync(SemVersionFromString)(version)).toBe("0.4.10");
  });

  it("constructs trusted values with make", () => {
    expect(SemVersion.make({ major: 1, minor: 2, patch: 3 })).toStrictEqual({
      major: 1,
      minor: 2,
      patch: 3,
    });
    expect(() => SemVersion.make({ major: -1, minor: 0, patch: 0 })).toThrow(
      "Schema validation failed"
    );
  });

  it.each([
    "",
    "0.4",
    "0.4.10.1",
    "0.5.0-beta.1",
    "01.2.3",
    "v1.2.3",
    " 1.2.3",
    "9007199254740992.1.0",
    "1000000000.0.0",
  ])("rejects %s", (value) => {
    expect(() => Schema.decodeSync(SemVersionFromString)(value)).toThrow(
      Schema.SchemaError
    );
  });

  it("orders versions numerically by major, minor, then patch", () => {
    const v049 = Schema.decodeSync(SemVersionFromString)("0.4.9");
    const v0410 = Schema.decodeSync(SemVersionFromString)("0.4.10");
    const v0100 = Schema.decodeSync(SemVersionFromString)("0.10.0");
    const v100 = Schema.decodeSync(SemVersionFromString)("1.0.0");

    expect(Order.isLessThan(semVersionOrder)(v049, v0410)).toBe(true);
    expect(Order.isLessThan(semVersionOrder)(v0410, v0100)).toBe(true);
    expect(Order.isLessThan(semVersionOrder)(v0100, v100)).toBe(true);
    expect(Order.isLessThan(semVersionOrder)(v0410, v0410)).toBe(false);
  });
});
