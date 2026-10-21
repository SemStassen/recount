import { ActivityId, ProjectId } from "@recount/kernel";
import type { Effect } from "effect";
import { Schema } from "effect";

const instant = Schema.Finite;

/** Domain-shaped local host boundary; no provider configuration or prompts. */
export const WorkSuggestionRequest = Schema.Struct({
  runId: Schema.String,
  start: instant,
  end: instant,
  projects: Schema.Array(Schema.Struct({ id: ProjectId, name: Schema.String })),
  activities: Schema.Array(
    Schema.Struct({ id: ActivityId, name: Schema.String })
  ),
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

export const WorkSuggestionResult = Schema.Struct({
  runId: Schema.String,
  start: instant,
  end: instant,
  suggestions: Schema.Array(WorkSuggestion),
  gaps: Schema.Array(Schema.Struct({ start: instant, end: instant })),
  observationCount: Schema.Finite,
});

export type WorkSuggestionResult = typeof WorkSuggestionResult.Type;

export class WorkSuggestionError extends Schema.TaggedError<WorkSuggestionError>()(
  "host/WorkSuggestionError",
  {
    reason: Schema.Literals([
      "unavailable",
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
  readonly generate: (
    request: WorkSuggestionRequest
  ) => Effect.Effect<WorkSuggestionResult, WorkSuggestionError>;
  readonly progress: (
    runId: string
  ) => Effect.Effect<WorkSuggestionProgress, WorkSuggestionError>;
  readonly cancel: (runId: string) => Effect.Effect<void, WorkSuggestionError>;
}
