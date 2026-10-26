import { ActivityId, ProjectId, WorkspaceId } from "@recount/kernel";
import type { DateTime, Effect } from "effect";
import { Schema } from "effect";

import { zonedDayBounds } from "#lib/utils/date-time.ts";

const instant = Schema.Finite;

/** One Workspace's calendar day, in the calendar's zone. `end` is the next day's start (exclusive). */
export const WorkSuggestionDayRange = Schema.Struct({
  workspaceId: WorkspaceId,
  start: instant,
  end: instant,
});

export type WorkSuggestionDayRange = typeof WorkSuggestionDayRange.Type;

/** The range of the calendar day containing `day`, in `day`'s zone. */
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
  ...WorkSuggestionDayRange.fields,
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
const WorkSuggestionStatus = Schema.Struct({
  kind: Schema.Literals(["pending", "accepted", "dismissed"]),
});

export const ReviewedWorkSuggestion = Schema.Struct({
  ...WorkSuggestion.fields,
  status: WorkSuggestionStatus,
});

export type ReviewedWorkSuggestion = typeof ReviewedWorkSuggestion.Type;

/**
 * A decision on one suggestion. A decision naming a suggestion that is gone or already decided
 * leaves the day unchanged, so a repeated or late one is harmless.
 */
export const WorkSuggestionDecision = Schema.Struct({
  kind: Schema.Literals(["accepted", "dismissed"]),
  suggestionId: Schema.String,
});

export type WorkSuggestionDecision = typeof WorkSuggestionDecision.Type;

/**
 * A day's view of the Workspace's suggestions on this device: those overlapping the day, with
 * their decisions. Storage is by instant, so a day can be any range, in any time zone.
 */
export const WorkSuggestionDay = Schema.Struct({
  ...WorkSuggestionDayRange.fields,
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
  readonly cancel: (runId: string) => Effect.Effect<void>;
  readonly listForDay: (
    dayRange: WorkSuggestionDayRange
  ) => Effect.Effect<WorkSuggestionDay>;
  readonly recordDecision: (
    dayRange: WorkSuggestionDayRange,
    decision: WorkSuggestionDecision
  ) => Effect.Effect<WorkSuggestionDay>;
  /** Called when a run the interface did not start stored a day; returns an unsubscribe. */
  readonly onDayChanged: (listener: () => void) => () => void;
  readonly getSettings: Effect.Effect<DailyReviewSettings>;
  readonly setSettings: (settings: DailyReviewSettings) => Effect.Effect<void>;
  /** Background generation and the reminder follow the Workspace set here. */
  readonly setActiveWorkspace: (
    workspace: ActiveWorkspace
  ) => Effect.Effect<void>;
  /** The day a notification asked to review, once; null when none is waiting. */
  readonly takeDayToOpen: Effect.Effect<WorkSuggestionDayRange | null>;
  /** Called when a day is requested while the interface is open; returns an unsubscribe. */
  readonly onDayToOpen: (listener: () => void) => () => void;
}
