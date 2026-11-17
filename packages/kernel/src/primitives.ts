import { DateTime, Schema, SchemaTransformation } from "effect";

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
  Schema.isPattern(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/u),
  Schema.isLowercased()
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

/** The instants [start, end). An empty period, where end equals start, is allowed. */
export const Period = Schema.Struct({
  start: Schema.DateTimeUtc,
  end: Schema.DateTimeUtc,
}).check(
  Schema.makeFilter(({ start, end }) =>
    DateTime.isLessThan(end, start)
      ? { path: ["end"], issue: "End the period after it starts" }
      : true
  )
);

export type Period = typeof Period.Type;

/** A Period encoded as epoch milliseconds. */
export const PeriodFromMillis = Schema.Struct({
  start: Schema.DateTimeUtcFromMillis,
  end: Schema.DateTimeUtcFromMillis,
}).pipe(Schema.decodeTo(Period));
