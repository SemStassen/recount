import { subtractIntervals } from "@recount/app-ui/host";
import { Schema } from "effect";

export const Interval = Schema.Struct({
  start: Schema.Finite,
  end: Schema.Finite,
});

export type Interval = typeof Interval.Type;

export const overlaps = (a: Interval, b: Interval) =>
  a.start < b.end && b.start < a.end;

export const byStart = (a: Interval, b: Interval) => a.start - b.start;

/** The parts of `intervals` outside `removed`, then `added`, merged where they touch. */
export function withCovered(
  intervals: ReadonlyArray<Interval>,
  removed: Interval,
  added: Interval
): Array<Interval> {
  const kept = intervals.flatMap((interval) =>
    subtractIntervals(interval, [removed])
  );

  const merged: Array<Interval> = [];

  for (const interval of [
    ...kept,
    ...(added.end > added.start ? [added] : []),
  ].toSorted(byStart)) {
    const last = merged.at(-1);

    if (last !== undefined && interval.start <= last.end) {
      merged[merged.length - 1] = {
        start: last.start,
        end: Math.max(last.end, interval.end),
      };
    } else {
      merged.push(interval);
    }
  }

  return merged;
}

/** The parts of `suggestion` that no `settled` interval covers. */
export function outside<S extends Interval & { readonly id: string }>(
  suggestion: S,
  settled: ReadonlyArray<Interval>
): Array<S> {
  const pieces = subtractIntervals(suggestion, settled);
  const [onlyPiece] = pieces;

  return pieces.length === 1 &&
    onlyPiece?.start === suggestion.start &&
    onlyPiece.end === suggestion.end
    ? [suggestion]
    : pieces.map((piece) => ({
        ...suggestion,
        ...piece,
        id: `${suggestion.id}@${piece.start}`,
      }));
}
