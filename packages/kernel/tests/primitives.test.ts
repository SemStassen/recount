import { assert, describe, it } from "@effect/vitest";
import { NonEmptyTrimmedString } from "@recount/kernel";
import { Schema } from "effect";

const decode = Schema.decodeUnknownSync(NonEmptyTrimmedString);

describe("NonEmptyTrimmedString", () => {
  it("trims surrounding whitespace", () => {
    assert.strictEqual(decode("  Client work  "), "Client work");
  });

  it("rejects a string that is empty after trimming", () => {
    assert.throws(() => {
      decode("   ");
    });
  });
});
