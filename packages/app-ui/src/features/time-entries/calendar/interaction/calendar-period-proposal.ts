import type { Period } from "@recount/kernel";
import { DateTime, Duration } from "effect";

import { timeEntryStep } from "../../time-entry-preview.ts";
import type { CalendarCardPiece } from "../layout/calendar-card-layout.ts";

const stepMillis = Duration.toMillis(timeEntryStep);

export type CalendarProposalMode = "create" | "move" | "start" | "end";

export interface CalendarHit {
  readonly instant: DateTime.Utc;
  readonly floor: DateTime.Utc;
  readonly nearest: DateTime.Utc;
}

export interface CalendarProposalIntent {
  readonly mode: CalendarProposalMode;
  readonly original: Period;
  readonly anchor: DateTime.Utc;
  /** The visible days, which a proposal never leaves. */
  readonly range: Period;
}

/** Period arithmetic for the UI only. The server owns persistence and authorization. */
export function proposeCalendarPeriod(
  intent: CalendarProposalIntent,
  hit: CalendarHit
): Period {
  const originalStart = intent.original.start.epochMilliseconds;
  const originalEnd = intent.original.end.epochMilliseconds;

  const delta =
    Math.round(
      (hit.instant.epochMilliseconds - intent.anchor.epochMilliseconds) /
        stepMillis
    ) * stepMillis;

  if (intent.mode === "move") {
    // Keep the grabbed point, including on a continuation, and preserve all precision.
    return {
      start: DateTime.makeUnsafe(originalStart + delta),
      end: DateTime.makeUnsafe(originalEnd + delta),
    };
  }

  const fixed = intent.mode === "start" ? originalEnd : originalStart;

  const proposed =
    intent.mode === "create"
      ? hit.nearest.epochMilliseconds
      : (intent.mode === "start" ? originalStart : originalEnd) + delta;

  const moving = Math.max(
    intent.range.start.epochMilliseconds,
    Math.min(intent.range.end.epochMilliseconds, proposed)
  );

  const start = Math.min(fixed, moving);
  let end = Math.max(fixed, moving);

  // Create and resize never make an empty period. Keep at least one step.
  if (start === end) {
    end = Math.min(intent.range.end.epochMilliseconds, start + stepMillis);

    if (end === start) {
      return {
        start: DateTime.makeUnsafe(
          Math.max(intent.range.start.epochMilliseconds, start - stepMillis)
        ),
        end: DateTime.makeUnsafe(end),
      };
    }
  }

  return {
    start: DateTime.makeUnsafe(start),
    end: DateTime.makeUnsafe(end),
  };
}

const contains = (piece: CalendarCardPiece, millis: number) =>
  piece.startUtc.epochMilliseconds <= millis &&
  piece.endUtc.epochMilliseconds > millis;

/** Padded layout pieces are geometry, never the source of persisted timestamps. */
export function getCalendarResizePieces(
  period: Period,
  pieces: ReadonlyArray<CalendarCardPiece>
) {
  const startMillis = period.start.epochMilliseconds;

  const lastMillis = Math.max(startMillis, period.end.epochMilliseconds - 1);

  return {
    start: pieces.find((piece) => contains(piece, startMillis)) ?? null,
    end: pieces.find((piece) => contains(piece, lastMillis)) ?? null,
  };
}
