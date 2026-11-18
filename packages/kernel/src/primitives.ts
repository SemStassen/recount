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

/** The instants [start, end). */
export const Period = Schema.Struct({
  start: Schema.DateTimeUtc,
  end: Schema.DateTimeUtc,
}).check(
  Schema.makeFilter(({ start, end }) =>
    DateTime.isLessThan(end, start)
      ? { path: ["end"], issue: "End the period at or after its start" }
      : true
  )
);

export type Period = typeof Period.Type;

export const PeriodFromDates = Schema.Struct({
  start: Schema.DateTimeUtcFromDate,
  end: Schema.DateTimeUtcFromDate,
}).pipe(Schema.decodeTo(Period));

export const PeriodFromMillis = Schema.Struct({
  start: Schema.DateTimeUtcFromMillis,
  end: Schema.DateTimeUtcFromMillis,
}).pipe(Schema.decodeTo(Period));

export const isPeriodOverlapping = (a: Period, b: Period) =>
  DateTime.isLessThan(a.start, b.end) && DateTime.isLessThan(b.start, a.end);

export function subtractPeriods(
  period: Period,
  removed: ReadonlyArray<Period>
): Array<Period> {
  let parts = [{ start: period.start, end: period.end }];

  for (const covered of removed) {
    parts = parts.flatMap((part) => {
      if (!isPeriodOverlapping(part, covered)) {
        return [part];
      }

      return [
        { start: part.start, end: covered.start },
        { start: covered.end, end: part.end },
      ].filter(({ start, end }) => DateTime.isGreaterThan(end, start));
    });
  }

  return parts;
}

/** A year, month and day without a time or zone, written `YYYY-MM-DD`. */
export const CalendarDate = Schema.String.check(
  Schema.makeFilter(
    (value) =>
      DateTime.make(`${value}T00:00:00Z`).pipe(
        Option.exists(
          (dateTime) => DateTime.formatIsoDateUtc(dateTime) === value
        )
      ),
    { message: "Expected a date such as 2026-11-01" }
  )
).pipe(Schema.brand("CalendarDate"));

export type CalendarDate = typeof CalendarDate.Type;
