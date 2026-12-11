import { DateTime, Function, Schema as S } from "effect";

/** A span between two instants, from `start` up to but not including `end`. It may be empty. */
export const Schema = S.Struct({
  start: S.DateTimeUtc,
  end: S.DateTimeUtc,
})
  .annotate({
    description:
      "ISO 8601 UTC instants. The range includes start and excludes end; end must be at or after start.",
  })
  .check(
    S.makeFilter(({ start, end }) =>
      DateTime.isLessThan(end, start)
        ? { path: ["end"], issue: "End must be at or after the start" }
        : true
    )
  );

export type TimeRange = typeof Schema.Type;

/** JavaScript dates on the encoded side, for database columns. */
export const FromDate = S.Struct({
  start: S.DateTimeUtcFromDate,
  end: S.DateTimeUtcFromDate,
}).pipe(S.decodeTo(Schema));

/** Whether the two share an instant. An empty range shares none, also inside another range. */
export const overlaps: {
  (that: TimeRange): (self: TimeRange) => boolean;
  (self: TimeRange, that: TimeRange): boolean;
} = Function.dual(2, (self: TimeRange, that: TimeRange): boolean =>
  DateTime.isLessThan(
    DateTime.max(self.start, that.start),
    DateTime.min(self.end, that.end)
  )
);

export const contains: {
  (instant: DateTime.DateTime): (self: TimeRange) => boolean;
  (self: TimeRange, instant: DateTime.DateTime): boolean;
} = Function.dual(
  2,
  (self: TimeRange, instant: DateTime.DateTime): boolean =>
    !DateTime.isLessThan(instant, self.start) &&
    DateTime.isLessThan(instant, self.end)
);

/** The non-empty parts of `self` that no range in `removed` covers, in order. */
export const subtract: {
  (removed: ReadonlyArray<TimeRange>): (self: TimeRange) => Array<TimeRange>;
  (self: TimeRange, removed: ReadonlyArray<TimeRange>): Array<TimeRange>;
} = Function.dual(
  2,
  (self: TimeRange, removed: ReadonlyArray<TimeRange>): Array<TimeRange> => {
    let parts = DateTime.isLessThan(self.start, self.end) ? [self] : [];

    for (const covered of removed) {
      parts = parts.flatMap((part) => {
        if (!overlaps(part, covered)) {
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
);
