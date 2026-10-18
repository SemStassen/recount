import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import type { TimeEntryId } from "@recount/kernel";
import { DateTime } from "effect";

import type { CalendarIntervalLayoutPiece } from "./calendar-interval-layout.ts";

export const CALENDAR_TIME_STEP_MINUTES = 15;

const stepMillis = CALENDAR_TIME_STEP_MINUTES * 60_000;

export type CalendarInteractionMode = "create" | "move" | "start" | "stop";

export interface CalendarInteractionInterval {
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
}

export interface CalendarInteractionHit {
  readonly instant: DateTime.Utc;
  readonly floor: DateTime.Utc;
  readonly nearest: DateTime.Utc;
}

export interface CalendarInteractionIntent {
  readonly mode: CalendarInteractionMode;
  readonly original: CalendarInteractionInterval;
  readonly anchor: DateTime.Utc;
  readonly rangeStart: DateTime.Utc;
  readonly rangeEnd: DateTime.Utc;
}

/** UI interval arithmetic only; persistence and authorization remain server-owned. */
export function proposeCalendarInterval(
  intent: CalendarInteractionIntent,
  hit: CalendarInteractionHit
): CalendarInteractionInterval {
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

  if (intent.mode === "create" && start === stop) {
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

export function hasSameCalendarInterval(
  a: CalendarInteractionInterval,
  b: CalendarInteractionInterval
) {
  return (
    a.startedAt.epochMilliseconds === b.startedAt.epochMilliseconds &&
    a.stoppedAt.epochMilliseconds === b.stoppedAt.epochMilliseconds
  );
}

/** Padded layout pieces are geometry, never the source of persisted timestamps. */
export function getCalendarResizePieces(
  interval: CalendarInteractionInterval,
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

const contains = (piece: CalendarIntervalLayoutPiece, millis: number) =>
  piece.startUtc.epochMilliseconds <= millis &&
  piece.endUtc.epochMilliseconds > millis;

export interface CalendarInteractionDraft extends CalendarInteractionInterval {
  readonly id: TimeEntryId;
  readonly scope: string;
  readonly source: CompletedTimeEntry | null;
  readonly phase: "dragging" | "selected" | "editing" | "saving" | "confirmed";
  readonly readBaseline: ReadonlyArray<CompletedTimeEntry>;
}
