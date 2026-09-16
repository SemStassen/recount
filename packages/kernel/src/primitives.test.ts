import { assert, describe, it } from "@effect/vitest";
import { Schema } from "effect";

import { Slug } from "./primitives.ts";

const decodeSlug = Schema.decodeUnknownSync(Slug);

describe("Slug schema", () => {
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
