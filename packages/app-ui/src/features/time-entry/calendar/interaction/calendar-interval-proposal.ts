import { DateTime, Duration } from "effect";

import { timeEntryStep } from "../../time-entry-interval.ts";
import type { TimeEntryInterval } from "../../time-entry-interval.ts";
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
  readonly original: TimeEntryInterval;
  readonly anchor: DateTime.Utc;
  readonly rangeStart: DateTime.Utc;
  readonly rangeEnd: DateTime.Utc;
}

/** Interval arithmetic for the UI only. The server owns persistence and authorization. */
export function proposeCalendarInterval(
  intent: CalendarProposalIntent,
  hit: CalendarHit
): TimeEntryInterval {
  const originalStart = intent.original.startedAt.epochMilliseconds;
  const originalStop = intent.original.stoppedAt.epochMilliseconds;

  const delta =
    Math.round(
      (hit.instant.epochMilliseconds - intent.anchor.epochMilliseconds) /
        stepMillis
    ) * stepMillis;

  if (intent.mode === "move") {
    // Keep the grabbed point, including on a continuation, and preserve all precision.
    return {
      startedAt: DateTime.makeUnsafe(originalStart + delta),
      stoppedAt: DateTime.makeUnsafe(originalStop + delta),
    };
  }

  const fixed = intent.mode === "start" ? originalStop : originalStart;

  const proposed =
    intent.mode === "create"
      ? hit.nearest.epochMilliseconds
      : (intent.mode === "start" ? originalStart : originalStop) + delta;

  const moving = Math.max(
    intent.rangeStart.epochMilliseconds,
    Math.min(intent.rangeEnd.epochMilliseconds, proposed)
  );

  const start = Math.min(fixed, moving);
  let stop = Math.max(fixed, moving);

  // Create and resize never make an empty interval. Keep at least one step.
  if (start === stop) {
    stop = Math.min(intent.rangeEnd.epochMilliseconds, start + stepMillis);

    if (stop === start) {
      return {
        startedAt: DateTime.makeUnsafe(
          Math.max(intent.rangeStart.epochMilliseconds, start - stepMillis)
        ),
        stoppedAt: DateTime.makeUnsafe(stop),
      };
    }
  }

  return {
    startedAt: DateTime.makeUnsafe(start),
    stoppedAt: DateTime.makeUnsafe(stop),
  };
}

const contains = (piece: CalendarIntervalLayoutPiece, millis: number) =>
  piece.startUtc.epochMilliseconds <= millis &&
  piece.endUtc.epochMilliseconds > millis;

/** Padded layout pieces are geometry, never the source of persisted timestamps. */
export function getCalendarResizePieces(
  interval: TimeEntryInterval,
  pieces: ReadonlyArray<CalendarIntervalLayoutPiece>
) {
  const startMillis = interval.startedAt.epochMilliseconds;

  const lastMillis = Math.max(
    startMillis,
    interval.stoppedAt.epochMilliseconds - 1
  );

  return {
    start: pieces.find((piece) => contains(piece, startMillis)) ?? null,
    stop: pieces.find((piece) => contains(piece, lastMillis)) ?? null,
  };
}
