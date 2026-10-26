import { ActivityId, ProjectId, WorkspaceId } from "@recount/kernel";
import type { DateTime, Effect } from "effect";
import { Schema } from "effect";

import { zonedDayBounds } from "#lib/utils/date-time.ts";

const instant = Schema.Finite;

/**
 * One calendar day of a Workspace, in the calendar time zone. `end` is the start of the next day
 * (exclusive).
 */
export const WorkSuggestionDayRange = Schema.Struct({
  workspaceId: WorkspaceId,
  start: instant,
  end: instant,
});

export type WorkSuggestionDayRange = typeof WorkSuggestionDayRange.Type;

/** The range of the calendar day that contains `day`, in the time zone of `day`. */
export function workSuggestionDayRange(
  workspaceId: WorkspaceId,
  day: DateTime.Zoned
): WorkSuggestionDayRange {
  const { start, end } = zonedDayBounds(day);

  return {
    workspaceId,
    start: start.epochMilliseconds,
    end: end.epochMilliseconds + 1,
  };
}

/** The parts of `interval` that none of `removed` covers, in order. */
export function subtractIntervals(
  interval: { readonly start: number; readonly end: number },
  removed: ReadonlyArray<{ readonly start: number; readonly end: number }>
): Array<{ start: number; end: number }> {
  let parts = [{ start: interval.start, end: interval.end }];

  for (const covered of removed) {
    parts = parts.flatMap((part) =>
      covered.end <= part.start || covered.start >= part.end
        ? [part]
        : [
            { start: part.start, end: covered.start },
            { start: covered.end, end: part.end },
          ].filter(({ start, end }) => end > start)
    );
  }

  return parts;
}

/** The Projects and Activities that a suggestion can name. */
export const WorkSuggestionCatalog = Schema.Struct({
  projects: Schema.Array(Schema.Struct({ id: ProjectId, name: Schema.String })),
  activities: Schema.Array(
    Schema.Struct({ id: ActivityId, name: Schema.String })
  ),
});

export type WorkSuggestionCatalog = typeof WorkSuggestionCatalog.Type;

/**
 * The local host boundary, in domain terms. It has no provider configuration or prompts.
 * `remaining` adds the work that finished after the last run of the day. `day` generates the full
 * day again.
 */
export const WorkSuggestionRequest = Schema.Struct({
  runId: Schema.String,
  scope: Schema.Literals(["remaining", "day"]),
  ...WorkSuggestionDayRange.fields,
  ...WorkSuggestionCatalog.fields,
});

export type WorkSuggestionRequest = typeof WorkSuggestionRequest.Type;

export const WorkSuggestion = Schema.Struct({
  id: Schema.String,
  start: instant,
  end: instant,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
});

export type WorkSuggestion = typeof WorkSuggestion.Type;

/** What the owner decided. Only accepted suggestions go to the server, as Time Entries. */
const WorkSuggestionStatus = Schema.Struct({
  kind: Schema.Literals(["pending", "accepted", "dismissed"]),
});

export const ReviewedWorkSuggestion = Schema.Struct({
  ...WorkSuggestion.fields,
  status: WorkSuggestionStatus,
});

export type ReviewedWorkSuggestion = typeof ReviewedWorkSuggestion.Type;

/**
 * A decision on one suggestion. If the decision names a suggestion that is gone or already decided,
 * the day does not change. Thus a repeated or late decision does no harm.
 */
export const WorkSuggestionDecision = Schema.Struct({
  kind: Schema.Literals(["accepted", "dismissed"]),
  suggestionId: Schema.String,
});

export type WorkSuggestionDecision = typeof WorkSuggestionDecision.Type;

/**
 * The view of one day over the suggestions of the Workspace on this device: the suggestions that
 * overlap the day, with their decisions. Storage is by instant, so a day can be any range, in any
 * time zone.
 */
export const WorkSuggestionDay = Schema.Struct({
  ...WorkSuggestionDayRange.fields,
  /**
   * Suggestions are final up to this point. Work after it that is still in progress is not shown
   * yet. Null when no run covered a part of the day.
   */
  through: Schema.NullOr(instant),
  suggestions: Schema.Array(ReviewedWorkSuggestion),
});

export type WorkSuggestionDay = typeof WorkSuggestionDay.Type;

export class WorkSuggestionError extends Schema.TaggedError<WorkSuggestionError>()(
  "host/WorkSuggestionError",
  {
    reason: Schema.Literals([
      "unavailable",
      "appleIntelligenceOff",
      "modelNotReady",
      "historyUnavailable",
      "evidenceChanged",
      "limitExceeded",
      "invalidResult",
      "cancelled",
      "busy",
      "failed",
    ]),
  }
) {}

export const WorkSuggestionProgress = Schema.Struct({
  runId: Schema.String,
  phase: Schema.Literals(["reading", "classifying", "complete"]),
  completed: Schema.Finite,
  total: Schema.Finite,
});

export type WorkSuggestionProgress = typeof WorkSuggestionProgress.Type;

/**
 * How the daily review runs on this device. Background generation adds finished periods of recorded
 * work to the suggestions of today. On workdays (Monday to Friday), the reminder shows a
 * notification at a local clock time when suggestions wait.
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
 * The Workspace that is open in the interface, with the catalog that suggestions can name and the
 * calendar time zone. Thus background runs and the reminder use the days that the calendar shows.
 */
export const ActiveWorkspace = Schema.Struct({
  workspaceId: WorkspaceId,
  catalog: WorkSuggestionCatalog,
  calendarZone: Schema.TimeZoneFromString,
});

export type ActiveWorkspace = typeof ActiveWorkspace.Type;

export interface WorkSuggestions {
  /** Generates the day of the request. Returns it with the earlier decisions kept. */
  readonly generate: (
    request: WorkSuggestionRequest
  ) => Effect.Effect<WorkSuggestionDay, WorkSuggestionError>;
  readonly progress: (
    runId: string
  ) => Effect.Effect<WorkSuggestionProgress, WorkSuggestionError>;
  readonly cancel: (runId: string) => Effect.Effect<void>;
  readonly listForDay: (
    dayRange: WorkSuggestionDayRange
  ) => Effect.Effect<WorkSuggestionDay>;
  readonly recordDecision: (
    dayRange: WorkSuggestionDayRange,
    decision: WorkSuggestionDecision
  ) => Effect.Effect<WorkSuggestionDay>;
  /**
   * Called when a run that the interface did not start stored a day. Returns an unsubscribe
   * function.
   */
  readonly onDayChanged: (listener: () => void) => () => void;
  readonly getSettings: Effect.Effect<DailyReviewSettings>;
  readonly setSettings: (settings: DailyReviewSettings) => Effect.Effect<void>;
  /** Background generation and the reminder use the Workspace that this sets. */
  readonly setActiveWorkspace: (
    workspace: ActiveWorkspace
  ) => Effect.Effect<void>;
  /** The day that a notification asked to review, one time. Null when no day waits. */
  readonly takeDayToOpen: Effect.Effect<WorkSuggestionDayRange | null>;
  /**
   * Called when a day is requested while the interface is open. Returns an unsubscribe function.
   */
  readonly onDayToOpen: (listener: () => void) => () => void;
}
