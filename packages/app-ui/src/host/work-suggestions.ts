import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceId,
} from "@recount/kernel";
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
  evidence: Schema.Array(WorkEvidence),
  uncertainBoundaries: Schema.Boolean,
});

export type WorkSuggestion = typeof WorkSuggestion.Type;

/** What the owner decided. Only accepted suggestions ever reach the server, as Time Entries. */
export const WorkSuggestionStatus = Schema.Union([
  Schema.Struct({ kind: Schema.Literals(["pending", "dismissed"]) }),
  Schema.Struct({
    kind: Schema.Literal("accepted"),
    timeEntryId: TimeEntryId,
    edited: Schema.Boolean,
  }),
]);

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
  Schema.Struct({ kind: Schema.Literal("opened") }),
  Schema.Struct({
    kind: Schema.Literal("accepted"),
    suggestionId: Schema.String,
    timeEntryId: TimeEntryId,
    edited: Schema.Boolean,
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
  /** Null when no run covered any of the day yet. */
  generation: Schema.NullOr(
    Schema.Struct({
      /** Suggestions are final up to here; work still in progress after it is not shown yet. */
      through: instant,
      /** Blocks the classifier could not classify; their suggestions name nothing. */
      unclassifiedBlocks: Schema.Finite,
    })
  ),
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
}
