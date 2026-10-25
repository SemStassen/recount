import { WorkSuggestionError } from "@recount/app-ui/host";
import type {
  WorkSuggestionRequest,
  WorkSuggestionProgress,
} from "@recount/app-ui/host";
import { Effect, Schema } from "effect";
import type { Scope } from "effect";

import type { RecordedActivityEvidence } from "../recorder/recording-engine.ts";
import type { GeneratedSuggestion, WorkSuggestionResult } from "./ports.ts";
import {
  prepareCandidates,
  preparationLimits,
} from "./work-suggestion-preparation.ts";
import type { Candidate } from "./work-suggestion-preparation.ts";

/** Failures confined to one block; the rest of the day can still be classified. */
const blockFailures: ReadonlySet<WorkSuggestionError["reason"]> = new Set([
  "limitExceeded",
  "invalidResult",
  "failed",
]);

export const Classification = Schema.Struct({
  candidateId: Schema.String,
  projectId: Schema.NullOr(Schema.String),
  activityId: Schema.NullOr(Schema.String),
});

/** A classification of `candidate` that picks only from the offered catalogs, decoded to their typed IDs. */
function offeredClassification(
  candidate: Candidate,
  request: WorkSuggestionRequest
) {
  return Schema.Struct({
    candidateId: Schema.Literal(candidate.id),
    projectId: Schema.NullOr(
      Schema.Literals(request.projects.map(({ id }) => id))
    ),
    activityId: Schema.NullOr(
      Schema.Literals(request.activities.map(({ id }) => id))
    ),
  });
}

interface WorkSuggestionGenerationDependencies {
  readonly readEvidence: (
    request: WorkSuggestionRequest
  ) => Effect.Effect<RecordedActivityEvidence, WorkSuggestionError>;
  /** Acquired only when there is recorded work to classify. */
  readonly acquireClassifier: Effect.Effect<
    {
      readonly classify: (
        candidate: Candidate,
        request: WorkSuggestionRequest
      ) => Effect.Effect<unknown, WorkSuggestionError>;
    },
    WorkSuggestionError,
    Scope.Scope
  >;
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
  previous: GeneratedSuggestion,
  suggestion: GeneratedSuggestion,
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
): Effect.fn.Return<WorkSuggestionResult, WorkSuggestionError, Scope.Scope> {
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

  const classifier = yield* Effect.cached(dependencies.acquireClassifier);
  const proposals: Array<GeneratedSuggestion> = [];
  let unclassifiedBlocks = 0;
  let lastBlockFailure: WorkSuggestionError | null = null;

  for (const [index, candidate] of candidates.entries()) {
    dependencies.reportProgress({
      runId: request.runId,
      phase: "classifying",
      completed: index,
      total: candidates.length,
    });

    // One block the model cannot handle leaves that block unclassified, not the whole day.
    const { classify } = yield* classifier;

    const classified = yield* classify(candidate, request).pipe(
      Effect.flatMap((reply) =>
        Schema.decodeUnknownEffect(offeredClassification(candidate, request))(
          reply
        ).pipe(
          Effect.mapError(
            () => new WorkSuggestionError({ reason: "invalidResult" })
          )
        )
      ),
      Effect.catchIf(
        (error) => blockFailures.has(error.reason),
        (error) => Effect.succeed(error)
      )
    );

    const isUnclassified = classified instanceof WorkSuggestionError;

    if (isUnclassified) {
      unclassifiedBlocks += 1;
      lastBlockFailure = classified;
    }

    const classification = isUnclassified
      ? { projectId: null, activityId: null }
      : classified;

    const suggestion: GeneratedSuggestion = {
      id: `${request.runId}:${candidate.id}`,
      start: candidate.start,
      end: candidate.end,
      evidence: candidate.evidence,
      uncertainBoundaries: true,
      projectId: classification.projectId,
      activityId: classification.activityId,
      unclassifiedBlocks: isUnclassified ? 1 : 0,
    };

    const previous = proposals.at(-1);

    if (previous && canMerge(previous, suggestion, snapshot)) {
      proposals[proposals.length - 1] = {
        ...previous,
        end: suggestion.end,
        evidence: [...previous.evidence, ...suggestion.evidence],
        unclassifiedBlocks:
          previous.unclassifiedBlocks + suggestion.unclassifiedBlocks,
      };
    } else {
      proposals.push(suggestion);
    }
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
    end: snapshot.end,
    suggestions: proposals,
    observationCount: snapshot.observations.length,
    failure: unclassifiedBlocks === candidates.length ? lastBlockFailure : null,
  };
});
