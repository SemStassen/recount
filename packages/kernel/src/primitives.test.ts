import { describe, expect, it } from "@effect/vitest";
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
      expect(Schema.decodeSync(HttpUrlString)(value)).toBe(value);
      expect(Schema.decodeSync(HttpUrlFromString)(value)).toStrictEqual(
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
    expect(() => Schema.decodeSync(HttpUrlString)(value)).toThrow(
      Schema.SchemaError
    );
    expect(() => Schema.decodeSync(HttpUrlFromString)(value)).toThrow(
      Schema.SchemaError
    );
  });
});

const decodeSlug = Schema.decodeSync(Slug);

describe("Slug schema", () => {
  it("accepts lowercase ASCII words separated by single hyphens", () => {
    expect(decodeSlug("client-work-2026")).toBe("client-work-2026");
  });

  it.each([
    "",
    "Client-work",
    "client_work",
    "client--work",
    "-client",
    "client-",
  ])("rejects %s", (value) => {
    expect(() => decodeSlug(value)).toThrow(Schema.SchemaError);
  });
});

const decodeHexColor = Schema.decodeSync(HexColor);

describe("HexColor schema", () => {
  it.each(["#abc", "#ABC", "#a1b2c3", "#A1B2C3"])("accepts %s", (value) => {
    expect(decodeHexColor(value)).toBe(value);
  });

  it.each([
    "",
    "abc",
    "#12",
    "#abcd",
    "#12345",
    "#1234567",
    "#a1b2c3d4",
    "#123456789",
    "#ggg",
  ])("rejects %s", (value) => {
    expect(() => decodeHexColor(value)).toThrow(Schema.SchemaError);
  });
});
