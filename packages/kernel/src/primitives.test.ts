import { assert, describe, it } from "@effect/vitest";
import { Schema } from "effect";

import { HexColor, Slug } from "./primitives.ts";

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

const decodeHexColor = Schema.decodeUnknownSync(HexColor);

describe("HexColor schema", () => {
  it.each(["#abc", "#ABC", "#a1b2c3", "#A1B2C3"])("accepts %s", (value) => {
    assert.strictEqual(decodeHexColor(value), value);
  });

  it.each([
    "abc",
    "#12",
    "#abcd",
    "#ABCD",
    "#12345",
    "#1234567",
    "#a1b2c3d4",
    "#A1B2C3D4",
    "#123456789",
    "#ggg",
  ])("rejects %s", (value) => {
    assert.throws(() => {
      decodeHexColor(value);
    });
  });
});
