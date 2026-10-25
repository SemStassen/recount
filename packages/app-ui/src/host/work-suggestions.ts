import { ActivityId, ProjectId, WorkspaceId } from "@recount/kernel";
import type { DateTime, Effect } from "effect";
import { Schema } from "effect";

import { zonedDayBounds } from "#lib/utils/date-time.ts";

const instant = Schema.Finite;

/** One Workspace's calendar day, in the calendar's zone. `end` is the next day's start (exclusive). */
export const WorkSuggestionDayKey = Schema.Struct({
  workspaceId: WorkspaceId,
  start: instant,
  end: instant,
});

export type WorkSuggestionDayKey = typeof WorkSuggestionDayKey.Type;

/** The key of the calendar day containing `day`, in `day`'s zone. */
export function workSuggestionDayKey(
  workspaceId: WorkspaceId,
  day: DateTime.Zoned
): WorkSuggestionDayKey {
  const { start, end } = zonedDayBounds(day);

  return {
    workspaceId,
    start: start.epochMilliseconds,
    end: end.epochMilliseconds + 1,
  };
}

/** The Projects and Activities a suggestion may name. */
export const WorkSuggestionCatalog = Schema.Struct({
  projects: Schema.Array(Schema.Struct({ id: ProjectId, name: Schema.String })),
  activities: Schema.Array(
    Schema.Struct({ id: ActivityId, name: Schema.String })
  ),
});

export type WorkSuggestionCatalog = typeof WorkSuggestionCatalog.Type;

/**
 * Domain-shaped local host boundary; no provider configuration or prompts. `remaining` adds
 * what finished since the day's last run; `day` generates the whole day again.
 */
export const WorkSuggestionRequest = Schema.Struct({
  runId: Schema.String,
  scope: Schema.Literals(["remaining", "day"]),
  ...WorkSuggestionDayKey.fields,
  ...WorkSuggestionCatalog.fields,
});

export type WorkSuggestionRequest = typeof WorkSuggestionRequest.Type;

export const WorkEvidence = Schema.Struct({
  id: Schema.String,
  timestamp: instant,
  app: Schema.String,
  window: Schema.String,
  url: Schema.NullOr(Schema.String),
  text: Schema.String,
  focused: Schema.NullOr(Schema.Boolean),
  display: Schema.String,
});

export type WorkEvidence = typeof WorkEvidence.Type;

export const WorkSuggestion = Schema.Struct({
  id: Schema.String,
  start: instant,
  end: instant,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
});

export type WorkSuggestion = typeof WorkSuggestion.Type;

/** What the owner decided. Only accepted suggestions ever reach the server, as Time Entries. */
export const WorkSuggestionStatus = Schema.Struct({
  kind: Schema.Literals(["pending", "accepted", "dismissed"]),
});

export type WorkSuggestionStatus = typeof WorkSuggestionStatus.Type;

export const ReviewedWorkSuggestion = Schema.Struct({
  ...WorkSuggestion.fields,
  status: WorkSuggestionStatus,
});

export type ReviewedWorkSuggestion = typeof ReviewedWorkSuggestion.Type;

/**
 * One review step on a day. Steps naming a suggestion that is gone or already decided leave
 * the day unchanged, so a repeated or late step is harmless.
 */
export const WorkSuggestionReview = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("accepted"),
    suggestionId: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal("dismissed"),
    suggestionId: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal("split"),
    suggestionId: Schema.String,
    at: instant,
  }),
  Schema.Struct({
    kind: Schema.Literal("merged"),
    suggestionId: Schema.String,
    nextSuggestionId: Schema.String,
  }),
]);

export type WorkSuggestionReview = typeof WorkSuggestionReview.Type;

/**
 * A day's view of the Workspace's suggestions on this device: those overlapping the day, with
 * their decisions. Storage is by instant, so a day can be any range, in any time zone.
 */
export const WorkSuggestionDay = Schema.Struct({
  ...WorkSuggestionDayKey.fields,
  /**
   * Suggestions are final up to here; work still in progress after it is not shown yet. Null
   * when no run covered any of the day yet.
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
 * How the daily review runs on this device. Background generation adds finished stretches of
 * recorded work to today's suggestions. The reminder notifies on workdays (Monday to Friday) at
 * a local clock time when suggestions are waiting.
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
 * The Workspace open in the interface, with the catalog suggestions may name and the calendar's
 * time zone, so background runs and the reminder use the days the calendar shows.
 */
export const ActiveWorkspace = Schema.Struct({
  workspaceId: WorkspaceId,
  catalog: WorkSuggestionCatalog,
  calendarZone: Schema.TimeZoneFromString,
});

export type ActiveWorkspace = typeof ActiveWorkspace.Type;

export interface WorkSuggestions {
  /** Generates the request's day and returns it with earlier decisions kept. */
  readonly generate: (
    request: WorkSuggestionRequest
  ) => Effect.Effect<WorkSuggestionDay, WorkSuggestionError>;
  readonly progress: (
    runId: string
  ) => Effect.Effect<WorkSuggestionProgress, WorkSuggestionError>;
  readonly cancel: (runId: string) => Effect.Effect<void, WorkSuggestionError>;
  readonly getDay: (
    key: WorkSuggestionDayKey
  ) => Effect.Effect<WorkSuggestionDay, WorkSuggestionError>;
  readonly review: (
    key: WorkSuggestionDayKey,
    review: WorkSuggestionReview
  ) => Effect.Effect<WorkSuggestionDay, WorkSuggestionError>;
  /** Called when a run the interface did not start stored a day; returns an unsubscribe. */
  readonly onDayChanged: (listener: () => void) => () => void;
  readonly getSettings: Effect.Effect<DailyReviewSettings, WorkSuggestionError>;
  readonly setSettings: (
    settings: DailyReviewSettings
  ) => Effect.Effect<void, WorkSuggestionError>;
  /** Background generation and the reminder follow the Workspace set here. */
  readonly setActiveWorkspace: (
    workspace: ActiveWorkspace
  ) => Effect.Effect<void, WorkSuggestionError>;
  /** The day a notification asked to review, once; null when none is waiting. */
  readonly takeRequestedDay: Effect.Effect<
    WorkSuggestionDayKey | null,
    WorkSuggestionError
  >;
  /** Called when a day is requested while the interface is open; returns an unsubscribe. */
  readonly onDayRequested: (listener: () => void) => () => void;
}
