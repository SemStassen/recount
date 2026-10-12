import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

import {
  EmailAddress,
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

describe("EmailAddress schema", () => {
  it("trims whitespace when decoding, including nested fields", () => {
    const email = Schema.decodeSync(EmailAddress)("  alice+work@example.com  ");
    expect(email).toBe("alice+work@example.com");
    expect(Schema.encodeSync(EmailAddress)(email)).toBe(
      "alice+work@example.com"
    );
    expect(
      Schema.decodeSync(Schema.Struct({ email: EmailAddress }))({
        email: "  alice@example.com  ",
      })
    ).toStrictEqual({ email: "alice@example.com" });
  });

  it("requires canonical values in trusted constructors", () => {
    expect(EmailAddress.make("alice@example.com")).toBe("alice@example.com");
    expect(() => EmailAddress.make("Alice@EXAMPLE.COM")).toThrow(
      "Schema validation failed"
    );
    expect(() => EmailAddress.make(" alice@example.com ")).toThrow(
      "Schema validation failed"
    );
  });

  it.each([
    "",
    "alice",
    "alice@",
    "@example.com",
    "alice@example",
    "Alice@example.com",
    "alice@EXAMPLE.COM",
  ])("rejects %s", (value) => {
    expect(() => Schema.decodeSync(EmailAddress)(value)).toThrow(
      Schema.SchemaError
    );
  });
});
