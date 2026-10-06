import { assert, describe, it } from "@effect/vitest";
import { Schema } from "effect";

import {
  HexColor,
  HttpUrlFromString,
  HttpUrlString,
  Slug,
} from "./primitives.ts";

describe("HTTP URL schemas", () => {
  it.each(["http://localhost:3001", "https://example.com/api"])(
    "preserves the string and decodes a URL for %s",
    (value) => {
      assert.strictEqual(Schema.decodeUnknownSync(HttpUrlString)(value), value);
      assert.deepStrictEqual(
        Schema.decodeUnknownSync(HttpUrlFromString)(value),
        new URL(value)
      );
    }
  );

  it.each([
    "",
    "localhost:3001",
    "/api",
    "https://",
    "ftp://example.com",
    "file:///tmp/app",
    "mailto:user@example.com",
  ])("rejects %s in both schemas", (value) => {
    assert.throws(() => {
      Schema.decodeUnknownSync(HttpUrlString)(value);
    });
    assert.throws(() => {
      Schema.decodeUnknownSync(HttpUrlFromString)(value);
    });
  });
});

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
