import type { Duration } from "effect";
import { DateTime, Schema } from "effect";

/** A span between two instants, from `start` up to but not including `end`. It may be empty. */
export const TimeRange = Schema.Struct({
  start: Schema.DateTimeUtc,
  end: Schema.DateTimeUtc,
})
  .annotate({
    description:
      "ISO 8601 UTC instants. The range includes start and excludes end; end must be at or after start.",
  })
  .check(
    Schema.makeFilter(({ start, end }) =>
      DateTime.isLessThan(end, start)
        ? { path: ["end"], issue: "End must be at or after the start" }
        : true
    )
  );

export type TimeRange = typeof TimeRange.Type;

export function timeRangeDuration(range: TimeRange): Duration.Duration {
  return DateTime.distance(range.start, range.end);
}

/** Whether the two share an instant. An empty range shares none, also inside another range. */
export function timeRangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return DateTime.isLessThan(
    DateTime.max(a.start, b.start),
    DateTime.min(a.end, b.end)
  );
}

function isTimeRangeEmpty(range: TimeRange): boolean {
  return DateTime.Equivalence(range.start, range.end);
}

export function timeRangeContains(
  range: TimeRange,
  instant: DateTime.DateTime
): boolean {
  return (
    !DateTime.isLessThan(instant, range.start) &&
    DateTime.isLessThan(instant, range.end)
  );
}

/** The non-empty parts of `range` that no range in `removed` covers, in order. */
export function subtractTimeRanges(
  range: TimeRange,
  removed: ReadonlyArray<TimeRange>
): Array<TimeRange> {
  let parts = isTimeRangeEmpty(range) ? [] : [range];

  for (const covered of removed) {
    parts = parts.flatMap((part) => {
      if (!timeRangesOverlap(part, covered)) {
        return [part];
      }

      return [
        { start: part.start, end: DateTime.min(part.end, covered.start) },
        { start: DateTime.max(part.start, covered.end), end: part.end },
      ].filter((piece) => DateTime.isLessThan(piece.start, piece.end));
    });
  }

  return parts;
}

/** Epoch milliseconds on the encoded side, for a boundary that carries only plain data. */
export const TimeRangeFromMillis = Schema.Struct({
  start: Schema.DateTimeUtcFromMillis,
  end: Schema.DateTimeUtcFromMillis,
}).pipe(Schema.decodeTo(TimeRange));

/** JavaScript dates on the encoded side, for database columns. */
export const TimeRangeFromDate = Schema.Struct({
  start: Schema.DateTimeUtcFromDate,
  end: Schema.DateTimeUtcFromDate,
}).pipe(Schema.decodeTo(TimeRange));
