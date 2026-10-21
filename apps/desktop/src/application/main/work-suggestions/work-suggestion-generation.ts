import { WorkSuggestionError } from "@recount/app-ui/host";
import type {
  WorkSuggestion,
  WorkSuggestionRequest,
  WorkSuggestionResult,
  WorkSuggestionProgress,
} from "@recount/app-ui/host";
import { Effect, Schema } from "effect";

import type { RecordedActivityEvidence } from "../../../shared/recorded-activity-contracts.ts";
import {
  prepareCandidates,
  preparationLimits,
} from "./work-suggestion-preparation.ts";
import type { Candidate } from "./work-suggestion-preparation.ts";

const MINIMUM_SUGGESTION_DURATION = 10 * 60_000;

export const Classification = Schema.Struct({
  candidateId: Schema.String,
  projectId: Schema.NullOr(Schema.String),
  activityId: Schema.NullOr(Schema.String),
});

interface WorkSuggestionGenerationDependencies {
  readonly readEvidence: (
    request: WorkSuggestionRequest
  ) => Effect.Effect<RecordedActivityEvidence, WorkSuggestionError>;
  readonly classify: (
    candidate: Candidate,
    request: WorkSuggestionRequest
  ) => Effect.Effect<unknown, WorkSuggestionError>;
  readonly reportProgress: (progress: WorkSuggestionProgress) => void;
}

function validSnapshot(
  request: WorkSuggestionRequest,
  snapshot: RecordedActivityEvidence
) {
  return (
    snapshot.start === request.start &&
    snapshot.end <= request.end &&
    snapshot.end >= snapshot.start &&
    !snapshot.observations.some(
      (e) =>
        e.timestamp < snapshot.start ||
        e.timestamp >= snapshot.end ||
        !Number.isFinite(e.timestamp)
    ) &&
    new Set(snapshot.observations.map((e) => e.id)).size ===
      snapshot.observations.length
  );
}

function canMerge(
  previous: WorkSuggestion,
  suggestion: WorkSuggestion,
  snapshot: RecordedActivityEvidence
) {
  const previousContext = previous.evidence.at(-1);
  const [nextContext] = suggestion.evidence;

  const hasSameContext =
    previousContext !== undefined &&
    nextContext !== undefined &&
    previousContext.app === nextContext.app &&
    previousContext.window === nextContext.window &&
    previousContext.url === nextContext.url;

  const hasClassification =
    suggestion.projectId !== null || suggestion.activityId !== null;

  const mayCombine = hasClassification || hasSameContext;

  const continuous =
    suggestion.start - previous.end <= preparationLimits.gap &&
    (hasClassification ||
      !snapshot.observations.some(
        (e) =>
          e.focused === true &&
          e.timestamp > previous.end &&
          e.timestamp < suggestion.start
      ));

  return (
    mayCombine &&
    continuous &&
    previous.projectId === suggestion.projectId &&
    previous.activityId === suggestion.activityId
  );
}

/** Local-only orchestration. No server mutation, authority, or persistence. */
export const generateWorkSuggestions = Effect.fn(
  "desktop/generateWorkSuggestions"
)(function* (
  request: WorkSuggestionRequest,
  dependencies: WorkSuggestionGenerationDependencies
): Effect.fn.Return<WorkSuggestionResult, WorkSuggestionError> {
  if (
    !Number.isFinite(request.start) ||
    !Number.isFinite(request.end) ||
    request.end <= request.start
  ) {
    return yield* new WorkSuggestionError({ reason: "invalidResult" });
  }

  dependencies.reportProgress({
    runId: request.runId,
    phase: "reading",
    completed: 0,
    total: 0,
  });
  const snapshot = yield* dependencies.readEvidence(request);

  if (!validSnapshot(request, snapshot)) {
    return yield* new WorkSuggestionError({ reason: "invalidResult" });
  }

  const { candidates } = prepareCandidates(snapshot);
  const proposals: Array<WorkSuggestion> = [];

  for (const [index, candidate] of candidates.entries()) {
    dependencies.reportProgress({
      runId: request.runId,
      phase: "classifying",
      completed: index,
      total: candidates.length,
    });

    const classification = yield* Schema.decodeUnknownEffect(Classification)(
      yield* dependencies.classify(candidate, request)
    ).pipe(
      Effect.mapError(
        () => new WorkSuggestionError({ reason: "invalidResult" })
      )
    );

    // The classifier may only pick from the offered catalogs; their entries carry typed IDs.
    const project =
      classification.projectId === null
        ? null
        : request.projects.find(({ id }) => id === classification.projectId);

    const activity =
      classification.activityId === null
        ? null
        : request.activities.find(({ id }) => id === classification.activityId);

    if (
      classification.candidateId !== candidate.id ||
      project === undefined ||
      activity === undefined
    ) {
      return yield* new WorkSuggestionError({ reason: "invalidResult" });
    }

    const suggestion: WorkSuggestion = {
      id: `${request.runId}:${candidate.id}`,
      start: candidate.start,
      end: candidate.end,
      evidence: candidate.evidence,
      uncertainBoundaries: true,
      projectId: project?.id ?? null,
      activityId: activity?.id ?? null,
    };

    const previous = proposals.at(-1);

    if (previous && canMerge(previous, suggestion, snapshot)) {
      proposals[proposals.length - 1] = {
        ...previous,
        end: suggestion.end,
        evidence: [...previous.evidence, ...suggestion.evidence],
      };
    } else {
      proposals.push(suggestion);
    }
  }

  // Apply the minimum after merging so short, matching blocks can form one chunk.
  const suggestions = proposals.filter(
    (suggestion) =>
      suggestion.end - suggestion.start >= MINIMUM_SUGGESTION_DURATION
  );

  const gaps: Array<WorkSuggestionResult["gaps"][number]> = [];
  let cursor = request.start;

  for (const suggestion of suggestions) {
    if (suggestion.start > cursor) {
      gaps.push({ start: cursor, end: suggestion.start });
    }

    cursor = suggestion.end;
  }

  if (cursor < request.end) {
    gaps.push({ start: cursor, end: request.end });
  }

  dependencies.reportProgress({
    runId: request.runId,
    phase: "complete",
    completed: candidates.length,
    total: candidates.length,
  });

  return {
    runId: request.runId,
    start: request.start,
    end: request.end,
    suggestions,
    gaps,
    observationCount: snapshot.observations.length,
  };
});
