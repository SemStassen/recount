import type { WorkSuggestion } from "@recount/app-ui/host";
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
  const kept = intervals.flatMap(({ start, end }) =>
    [
      { start, end: Math.min(end, removed.start) },
      { start: Math.max(start, removed.end), end },
    ].filter((piece) => piece.end > piece.start)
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

/**
 * The part of `suggestion` within `piece`, keeping the evidence observed there. The first and
 * last pieces also keep evidence at the suggestion's own edges.
 */
export function slice<S extends WorkSuggestion>(
  suggestion: S,
  piece: Interval,
  id: string
): S {
  return {
    ...suggestion,
    id,
    start: piece.start,
    end: piece.end,
    evidence: suggestion.evidence.filter(
      ({ timestamp }) =>
        (timestamp >= piece.start || piece.start === suggestion.start) &&
        (timestamp < piece.end || piece.end === suggestion.end)
    ),
  };
}

/** The parts of `suggestion` that no `settled` interval covers. */
export function outside<S extends WorkSuggestion>(
  suggestion: S,
  settled: ReadonlyArray<Interval>
): Array<S> {
  let pieces: Array<Interval> = [suggestion];

  for (const covered of settled) {
    pieces = pieces.flatMap((piece) =>
      covered.end <= piece.start || covered.start >= piece.end
        ? [piece]
        : [
            { start: piece.start, end: covered.start },
            { start: covered.end, end: piece.end },
          ].filter(({ start, end }) => end > start)
    );
  }

  return pieces.length === 1 && pieces[0] === suggestion
    ? [suggestion]
    : pieces.map((piece) =>
        slice(suggestion, piece, `${suggestion.id}@${piece.start}`)
      );
}
