import type { TimeRange, Weekday } from "@recount/kernel";
import { DateTime, Duration } from "effect";

/** The index of each weekday, as `Date.getDay` counts them (Sunday is 0). Effect DateTime uses the same order. */
export const weekdayIndex = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
} as const satisfies Record<Weekday, number>;

export function startOfDayInZone(
  instant: DateTime.DateTime,
  timeZone: DateTime.TimeZone
): DateTime.Zoned {
  return instant.pipe(DateTime.setZone(timeZone), DateTime.startOf("day"));
}

export function zonedFromMillis(
  millis: number,
  timeZone: DateTime.TimeZone
): DateTime.Zoned {
  return DateTime.setZone(DateTime.makeUnsafe(millis), timeZone);
}

/** Adds local dates and returns the target day's start, not the original clock time. */
export function addCalendarDays(
  day: DateTime.Zoned,
  days: number
): DateTime.Zoned {
  // Today's midnight may have resolved to 01:00; do not carry that into tomorrow.
  return DateTime.startOf(DateTime.add(day, { days }), "day");
}

export function zonedDayBounds(day: DateTime.Zoned) {
  const start = DateTime.startOf(day, "day");
  const nextStart = addCalendarDays(start, 1);

  return {
    start,
    end: DateTime.subtractDuration(nextStart, Duration.millis(1)),
  };
}

/** The calendar day as a range, ending where the next day starts. */
export function zonedDayRange(day: DateTime.Zoned): TimeRange {
  const start = DateTime.startOf(day, "day");

  return {
    start: DateTime.toUtc(start),
    end: DateTime.toUtc(addCalendarDays(start, 1)),
  };
}

export function instantsEvery<A extends DateTime.DateTime>(
  start: A,
  end: DateTime.DateTime,
  step: Duration.Duration
): Array<A> {
  const stepMillis = Duration.toMillis(step);

  if (!Number.isFinite(stepMillis) || stepMillis <= 0) {
    throw new RangeError("step must be a positive finite duration");
  }

  const count = Math.max(
    0,
    Math.floor(
      (DateTime.toEpochMillis(end) - DateTime.toEpochMillis(start)) / stepMillis
    ) + 1
  );

  // Duration arithmetic moves between instants, including repeated local times.
  return Array.from({ length: count }, (_, index) =>
    DateTime.addDuration(start, Duration.millis(index * stepMillis))
  );
}

export function isSameDayInZone(
  left: DateTime.DateTime,
  right: DateTime.DateTime,
  timeZone: DateTime.TimeZone
): boolean {
  return DateTime.Equivalence(
    startOfDayInZone(left, timeZone),
    startOfDayInZone(right, timeZone)
  );
}

interface OffsetTransition {
  readonly atUtc: DateTime.Utc;
  readonly offsetBeforeMillis: number;
  readonly offsetAfterMillis: number;
}

/** Exact offset changes after start and up to end, in start's time zone. */
export function getOffsetTransitions(
  start: DateTime.Zoned,
  end: DateTime.DateTime
): Array<OffsetTransition> {
  if (DateTime.isTimeZoneOffset(start.zone)) {
    return [];
  }

  const offsetAt = (millis: number) =>
    DateTime.zonedOffset(
      DateTime.setZone(DateTime.makeUnsafe(millis), start.zone)
    );

  const transitions: Array<OffsetTransition> = [];
  const stepMillis = Duration.toMillis(Duration.hours(1));
  let offset = DateTime.zonedOffset(start);

  // IANA offset changes are separated by much more than an hour. Find the
  // changed interval, then resolve its exact instant, including half-hour shifts.
  for (let probe = start.epochMilliseconds; probe < end.epochMilliseconds;) {
    const nextProbe = Math.min(probe + stepMillis, end.epochMilliseconds);
    const nextOffset = offsetAt(nextProbe);

    if (nextOffset !== offset) {
      let low = probe;
      let high = nextProbe;

      while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);

        if (offsetAt(middle) === offset) {
          low = middle;
        } else {
          high = middle;
        }
      }

      transitions.push({
        atUtc: DateTime.makeUnsafe(high),
        offsetBeforeMillis: offset,
        offsetAfterMillis: nextOffset,
      });
      offset = nextOffset;
    }

    probe = nextProbe;
  }

  return transitions;
}

// A day such as "2026-11-01" has no zone, so it is drawn as UTC midnight in pickers and text.
export function dayToUtcDate(day: string): Date {
  return DateTime.toDate(DateTime.makeUnsafe(day));
}

export function utcDateToDay(date: Date): string {
  return DateTime.formatIsoDateUtc(DateTime.makeUnsafe(date));
}
