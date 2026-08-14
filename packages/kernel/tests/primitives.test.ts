import { assert, describe, it } from "@effect/vitest";
import { NonEmptyTrimmedString, Slug } from "@recount/kernel";
import { Schema } from "effect";

const decode = Schema.decodeUnknownSync(NonEmptyTrimmedString);
const decodeSlug = Schema.decodeUnknownSync(Slug);

describe(Slug, () => {
  it("accepts lowercase ASCII words separated by single hyphens", () => {
    assert.strictEqual(decodeSlug("client-work-2026"), "client-work-2026");
  });

  it.each(["Client-work", "client_work", "client--work", "-client", "client-"])(
    "rejects %s",
    (value) => {
      assert.throws(() => {
        decodeSlug(value);
      });
    }
  );
});

describe(NonEmptyTrimmedString, () => {
  it("trims surrounding whitespace", () => {
    assert.strictEqual(decode("  Client work  "), "Client work");
  });

  it("rejects a string that is empty after trimming", () => {
    assert.throws(() => {
      decode("   ");
    });
  });
});
