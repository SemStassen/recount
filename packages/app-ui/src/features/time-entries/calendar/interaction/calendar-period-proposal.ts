import type { Period } from "@recount/kernel";
import { DateTime, Duration } from "effect";

import { timeEntryStep } from "../../time-entry-preview.ts";
import type { CalendarIntervalLayoutPiece } from "../layout/calendar-interval-layout.ts";

const stepMillis = Duration.toMillis(timeEntryStep);

export type CalendarProposalMode = "create" | "move" | "start" | "stop";

export interface CalendarHit {
  readonly instant: DateTime.Utc;
  readonly floor: DateTime.Utc;
  readonly nearest: DateTime.Utc;
}

export interface CalendarProposalIntent {
  readonly mode: CalendarProposalMode;
  readonly original: Period;
  readonly anchor: DateTime.Utc;
  readonly rangeStart: DateTime.Utc;
  readonly rangeEnd: DateTime.Utc;
}

/** Period arithmetic for the UI only. The server owns persistence and authorization. */
export function proposeCalendarPeriod(
  intent: CalendarProposalIntent,
  hit: CalendarHit
): Period {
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
    intent.rangeStart.epochMilliseconds,
    Math.min(intent.rangeEnd.epochMilliseconds, proposed)
  );

  const start = Math.min(fixed, moving);
  let stop = Math.max(fixed, moving);

  // Create and resize never make an empty period. Keep at least one step.
  if (start === stop) {
    stop = Math.min(intent.rangeEnd.epochMilliseconds, start + stepMillis);

    if (stop === start) {
      return {
        start: DateTime.makeUnsafe(
          Math.max(intent.rangeStart.epochMilliseconds, start - stepMillis)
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

const contains = (piece: CalendarIntervalLayoutPiece, millis: number) =>
  piece.startUtc.epochMilliseconds <= millis &&
  piece.endUtc.epochMilliseconds > millis;

/** Padded layout pieces are geometry, never the source of persisted timestamps. */
export function getCalendarResizePieces(
  period: Period,
  pieces: ReadonlyArray<CalendarIntervalLayoutPiece>
) {
  const startMillis = period.start.epochMilliseconds;

  const lastMillis = Math.max(startMillis, period.end.epochMilliseconds - 1);

  return {
    start: pieces.find((piece) => contains(piece, startMillis)) ?? null,
    stop: pieces.find((piece) => contains(piece, lastMillis)) ?? null,
  };
}
