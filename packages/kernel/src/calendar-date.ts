import {
  DateTime,
  Function,
  Option,
  Order as EffectOrder,
  Schema as S,
} from "effect";

/** A year, month and day without a time or zone, written `YYYY-MM-DD`. PostgreSQL has no year 0. */
export const Schema = S.String.check(
  S.isPattern(/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/u),
  S.makeFilter(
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
).pipe(S.brand("CalendarDate"));

export type CalendarDate = typeof Schema.Type;

export function make(value: string): CalendarDate {
  return Schema.make(value);
}

export const Order: EffectOrder.Order<CalendarDate> = EffectOrder.String;

export function inZone(
  instant: DateTime.DateTime,
  timeZone: DateTime.TimeZone
): CalendarDate {
  return make(DateTime.formatIsoDate(DateTime.setZone(instant, timeZone)));
}

export const addDays: {
  (days: number): (self: CalendarDate) => CalendarDate;
  (self: CalendarDate, days: number): CalendarDate;
} = Function.dual(2, (self: CalendarDate, days: number): CalendarDate =>
  make(
    DateTime.formatIsoDateUtc(DateTime.add(DateTime.makeUnsafe(self), { days }))
  )
);
