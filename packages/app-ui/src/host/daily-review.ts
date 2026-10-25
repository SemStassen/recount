import { WorkspaceId } from "@recount/kernel";
import type { Effect } from "effect";
import { Schema } from "effect";

import {
  WorkSuggestionCatalog,
  WorkSuggestionDayKey,
} from "./work-suggestions.ts";

export class DailyReviewError extends Schema.TaggedError<DailyReviewError>()(
  "host/DailyReviewError",
  {}
) {}

/**
 * How the daily review runs on this device, for the active Workspace. Background generation
 * adds finished stretches of work to today's suggestions while recording is on. The reminder
 * notifies on workdays (Monday to Friday) at a local clock time when suggestions are waiting.
 */
export const DailyReviewSettings = Schema.Struct({
  backgroundGeneration: Schema.Boolean,
  reminder: Schema.Struct({
    enabled: Schema.Boolean,
    minutesAfterMidnight: Schema.Int.check(
      Schema.isBetween({ minimum: 0, maximum: 1439 })
    ),
  }),
});

export type DailyReviewSettings = typeof DailyReviewSettings.Type;

/**
 * The Workspace last opened in the interface, with the catalog suggestions may name and the
 * calendar's time zone, so background runs and the reminder use the days the calendar shows.
 */
export const ActiveWorkspace = Schema.Struct({
  workspaceId: WorkspaceId,
  catalog: WorkSuggestionCatalog,
  calendarZone: Schema.TimeZoneFromString,
});

export type ActiveWorkspace = typeof ActiveWorkspace.Type;

/** A sitting from opening a day's review to the last step taken in it. */
export const ReviewSession = Schema.Struct({
  day: WorkSuggestionDayKey,
  startedAt: Schema.Finite,
  endedAt: Schema.Finite,
  accepted: Schema.Finite,
  acceptedWithEdits: Schema.Finite,
  dismissed: Schema.Finite,
});

export type ReviewSession = typeof ReviewSession.Type;

export interface DailyReview {
  readonly getSettings: Effect.Effect<DailyReviewSettings, DailyReviewError>;
  readonly setSettings: (
    settings: DailyReviewSettings
  ) => Effect.Effect<void, DailyReviewError>;
  /** Background generation and the reminder follow the Workspace set here. */
  readonly setActiveWorkspace: (
    workspace: ActiveWorkspace
  ) => Effect.Effect<void, DailyReviewError>;
  /** Most recent first, at most ten. */
  readonly listSessions: Effect.Effect<
    ReadonlyArray<ReviewSession>,
    DailyReviewError
  >;
  /** The day a notification asked to review, once; null when none is waiting. */
  readonly takeRequestedDay: Effect.Effect<
    WorkSuggestionDayKey | null,
    DailyReviewError
  >;
  /** Called when a day is requested while the interface is open; returns an unsubscribe. */
  readonly onDayRequested: (listener: () => void) => () => void;
}
