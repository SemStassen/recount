import { ActivityId, ProjectId, WorkspaceId } from "@recount/kernel";
import * as TimeRange from "@recount/kernel/time-range";
import type { Effect, DateTime } from "effect";
import { Schema } from "effect";

import { zonedDayRange } from "#lib/date-time.ts";

/** One calendar day of a Workspace, in the calendar time zone. The range ends where the next day starts. */
export const WorkSuggestionDayRange = Schema.Struct({
  workspaceId: WorkspaceId,
  range: TimeRange.Schema,
});

export type WorkSuggestionDayRange = typeof WorkSuggestionDayRange.Type;

export function workSuggestionDayRange(
  workspaceId: WorkspaceId,
  day: DateTime.Zoned
): WorkSuggestionDayRange {
  return { workspaceId, range: zonedDayRange(day) };
}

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
  interval: TimeRange.Schema,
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
  kind: WorkSuggestionStatus.fields.kind.pick(["accepted", "dismissed"]),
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
  through: Schema.NullOr(Schema.DateTimeUtc),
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
  /** Generates the day of the request. Returns it with the earlier decisions kept. */
  readonly generate: (
    request: WorkSuggestionRequest
  ) => Effect.Effect<WorkSuggestionDay, WorkSuggestionError>;
  readonly getProgress: (
    runId: string
  ) => Effect.Effect<WorkSuggestionProgress, WorkSuggestionError>;
  readonly cancel: (runId: string) => Effect.Effect<void>;
  readonly getDay: (
    dayRange: WorkSuggestionDayRange
  ) => Effect.Effect<WorkSuggestionDay>;
  readonly recordDecision: (
    dayRange: WorkSuggestionDayRange,
    decision: WorkSuggestionDecision
  ) => Effect.Effect<WorkSuggestionDay>;
  readonly onChanged: (listener: () => void) => () => void;
}
