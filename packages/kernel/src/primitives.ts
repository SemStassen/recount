import { DateTime, Option, Schema, SchemaTransformation } from "effect";

export const HttpUrlString = Schema.String.check(
  Schema.makeFilter(
    (value) => {
      const url = URL.parse(value);

      return url?.protocol === "http:" || url?.protocol === "https:";
    },
    { message: "Expected an absolute HTTP(S) URL" }
  )
);

export const HttpUrlFromString = HttpUrlString.pipe(
  Schema.decodeTo(Schema.URL, SchemaTransformation.urlFromString)
);

export const EmailAddress = Schema.Trim.check(
  Schema.isPattern(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/u)
).pipe(Schema.brand("EmailAddress"));

export type EmailAddress = typeof EmailAddress.Type;

export const Slug = Schema.NonEmptyString.check(
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u)
).pipe(Schema.brand("Slug"));

export type Slug = typeof Slug.Type;

export const HexColor = Schema.NonEmptyString.check(
  Schema.isPattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/u)
).pipe(Schema.brand("HexColor"));

export type HexColor = typeof HexColor.Type;

export const WorkspaceRole = Schema.Literals(["owner", "admin", "member"]);

export type WorkspaceRole = typeof WorkspaceRole.Type;

export const Weekday = Schema.Literals([
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
]);

export type Weekday = typeof Weekday.Type;

export const ClockFormat = Schema.Literals(["12h", "24h"]);

export type ClockFormat = typeof ClockFormat.Type;

/** A year, month and day without a time or zone, written `YYYY-MM-DD`. PostgreSQL has no year 0. */
export const CalendarDate = Schema.String.check(
  Schema.isPattern(/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/u),
  Schema.makeFilter(
    // Date rolls 2026-02-30 over to March 2, so a real date survives the round trip unchanged.
    (value) =>
      !value.startsWith("0000") &&
      DateTime.make(`${value}T00:00:00Z`).pipe(
        Option.exists(
          (dateTime) => DateTime.formatIsoDateUtc(dateTime) === value
        )
      ),
    { message: "Expected a date such as 2026-11-01" }
  )
).pipe(Schema.brand("CalendarDate"));

export type CalendarDate = typeof CalendarDate.Type;

export const CalendarMonth = Schema.String.check(
  Schema.isPattern(/^\d{4}-(?:0[1-9]|1[0-2])$/u),
  Schema.makeFilter((value) => !value.startsWith("0000"), {
    message: "Expected a month such as 2026-11",
  })
).pipe(Schema.brand("CalendarMonth"));

export type CalendarMonth = typeof CalendarMonth.Type;
