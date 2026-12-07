import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

import {
  CalendarDate,
  CalendarMonth,
  EmailAddress,
  HttpUrlFromString,
  HttpUrlString,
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

describe("CalendarDate schema", () => {
  it.each(["2026-11-01", "2024-02-29", "0999-01-01"])("accepts %s", (value) => {
    expect(Schema.is(CalendarDate)(value)).toBe(true);
  });

  it.each([
    "2026-02-29",
    "2026-02-30",
    "2026-13-01",
    "2026-1-01",
    " 2026-11-01",
    "+002026-11-01",
    "2026-11-01T00:00:00Z",
  ])("rejects %s", (value) => {
    expect(Schema.is(CalendarDate)(value)).toBe(false);
  });
});

describe("CalendarMonth schema", () => {
  it.each(["2026-11", "2024-02", "0999-01"])("accepts %s", (value) => {
    expect(Schema.is(CalendarMonth)(value)).toBe(true);
  });

  it.each(["2026-00", "2026-13", "0000-01", "2026-11-01", "2026-1"])(
    "rejects %s",
    (value) => {
      expect(Schema.is(CalendarMonth)(value)).toBe(false);
    }
  );
});
