import { describe, expect, it } from "@effect/vitest";
import { DateTime, Schema } from "effect";

import {
  EmailAddress,
  HttpUrlFromString,
  HttpUrlString,
  Period,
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

describe(Period, () => {
  const nine = DateTime.makeUnsafe("2026-10-19T09:00:00Z");
  const ten = DateTime.makeUnsafe("2026-10-19T10:00:00Z");

  it.each([
    ["an end after the start", nine, ten],
    ["an empty period", nine, nine],
  ])("accepts %s", (_, start, end) => {
    expect(Schema.decodeSync(Period)({ start, end })).toStrictEqual({
      start,
      end,
    });
  });

  it("rejects an end before the start", () => {
    expect(() => Schema.decodeSync(Period)({ start: ten, end: nine })).toThrow(
      "End the period at or after its start"
    );
  });
});
