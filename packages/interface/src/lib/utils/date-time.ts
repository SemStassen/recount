import { DateTime, Duration } from "effect";

export function startOfDayInZone(
  instant: DateTime.DateTime,
  timeZone: DateTime.TimeZone
): DateTime.Zoned {
  return instant.pipe(DateTime.setZone(timeZone), DateTime.startOf("day"));
}

/** Creates a zoned DateTime from epoch milliseconds and a time zone. */
export function zonedFromMillis(
  millis: number,
  timeZone: DateTime.TimeZone
): DateTime.Zoned {
  return DateTime.setZone(DateTime.makeUnsafe(millis), timeZone);
}

export function zonedDayBounds(day: DateTime.Zoned) {
  return {
    start: DateTime.startOf(day, "day"),
    end: DateTime.endOf(day, "day"),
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

/** Checks whether two instants fall on the same day in the chosen time zone. */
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
