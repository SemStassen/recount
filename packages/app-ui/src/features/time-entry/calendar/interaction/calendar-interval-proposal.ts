import { timeRangeContains } from "@recount/kernel";
import type { TimeRange } from "@recount/kernel";
import { DateTime, Duration } from "effect";

import { timeEntryStep } from "../../time-entry-step.ts";
import type { CalendarIntervalLayoutPiece } from "../layout/layout-calendar-intervals.ts";

const stepMillis = Duration.toMillis(timeEntryStep);

export type CalendarProposalMode = "create" | "move" | "start" | "stop";

export interface CalendarHit {
  readonly instant: DateTime.Utc;
  readonly floor: DateTime.Utc;
  readonly nearest: DateTime.Utc;
}

export interface CalendarProposalIntent {
  readonly mode: CalendarProposalMode;
  readonly original: TimeRange;
  readonly anchor: DateTime.Utc;
  readonly range: TimeRange;
}

/** Interval arithmetic for the UI only. The server owns persistence and authorization. */
export function proposeCalendarInterval(
  intent: CalendarProposalIntent,
  hit: CalendarHit
): TimeRange {
  const originalStart = intent.original.start.epochMilliseconds;
  const originalStop = intent.original.end.epochMilliseconds;

  const delta =
    Math.round(
      (hit.instant.epochMilliseconds - intent.anchor.epochMilliseconds) /
        stepMillis
    ) * stepMillis;

  if (intent.mode === "move") {
    // Keep the grabbed point, including on a continuation, and preserve all precision.
    return {
      start: DateTime.makeUnsafe(originalStart + delta),
      end: DateTime.makeUnsafe(originalStop + delta),
    };
  }

  const fixed = intent.mode === "start" ? originalStop : originalStart;

  const proposed =
    intent.mode === "create"
      ? hit.nearest.epochMilliseconds
      : (intent.mode === "start" ? originalStart : originalStop) + delta;

  const moving = Math.max(
    intent.range.start.epochMilliseconds,
    Math.min(intent.range.end.epochMilliseconds, proposed)
  );

  const start = Math.min(fixed, moving);
  let stop = Math.max(fixed, moving);

  // Create and resize never make an empty interval. Keep at least one step.
  if (start === stop) {
    stop = Math.min(intent.range.end.epochMilliseconds, start + stepMillis);

    if (stop === start) {
      return {
        start: DateTime.makeUnsafe(
          Math.max(intent.range.start.epochMilliseconds, start - stepMillis)
        ),
        end: DateTime.makeUnsafe(stop),
      };
    }
  }

  return {
    start: DateTime.makeUnsafe(start),
    end: DateTime.makeUnsafe(stop),
  };
}

/** Padded layout pieces are geometry, never the source of persisted timestamps. */
export function getCalendarResizePieces(
  interval: TimeRange,
  pieces: ReadonlyArray<CalendarIntervalLayoutPiece>
) {
  const last = DateTime.max(
    interval.start,
    DateTime.subtractDuration(interval.end, Duration.millis(1))
  );

  return {
    start:
      pieces.find((piece) => timeRangeContains(piece.range, interval.start)) ??
      null,
    stop: pieces.find((piece) => timeRangeContains(piece.range, last)) ?? null,
  };
}
