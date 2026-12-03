import { WorkSuggestionError } from "@recount/app-ui/host";
import type {
  WorkSuggestionRequest,
  WorkSuggestionProgress,
} from "@recount/app-ui/host";
import { DateTime, Effect, Result, Schema } from "effect";
import type { Scope } from "effect";

import type { RecordedActivityEvidence } from "../recorder/recording-engine.ts";
import type { GeneratedSuggestion, WorkSuggestionResult } from "./ports.ts";
import {
  prepareCandidates,
  preparationLimits,
} from "./work-suggestion-preparation.ts";
import type { Candidate } from "./work-suggestion-preparation.ts";

/** Failures that affect only one block. The run can still classify the rest of the day. */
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
  /** The run acquires it only when there is Recorded Activity to classify. */
  readonly acquireClassifier: Effect.Effect<
    {
      readonly classify: (
        candidate: Candidate,
        request: WorkSuggestionRequest
      ) => Effect.Effect<unknown, WorkSuggestionError>;
    },
    never,
    Scope.Scope
  >;
  readonly reportProgress: (progress: WorkSuggestionProgress) => void;
}

function isValidSnapshot(
  request: WorkSuggestionRequest,
  snapshot: RecordedActivityEvidence
) {
  const { start, end } = snapshot.range;

  return (
    start.epochMilliseconds === request.range.start.epochMilliseconds &&
    !DateTime.isLessThan(end, start) &&
    !DateTime.isGreaterThan(end, request.range.end) &&
    !snapshot.observations.some(
      (e) =>
        e.timestamp < start.epochMilliseconds ||
        e.timestamp >= end.epochMilliseconds ||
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
    suggestion.interval.start.epochMilliseconds -
      previous.interval.end.epochMilliseconds <=
      preparationLimits.gap &&
    (hasClassification ||
      !snapshot.observations.some(
        (e) =>
          e.focused === true &&
          e.timestamp > previous.interval.end.epochMilliseconds &&
          e.timestamp < suggestion.interval.start.epochMilliseconds
      ));

  return (
    mayCombine &&
    continuous &&
    previous.projectId === suggestion.projectId &&
    previous.activityId === suggestion.activityId
  );
}

export const generateWorkSuggestions = Effect.fn("generateWorkSuggestions")(
  function* (
    request: WorkSuggestionRequest,
    dependencies: WorkSuggestionGenerationDependencies
  ): Effect.fn.Return<WorkSuggestionResult, WorkSuggestionError, Scope.Scope> {
    dependencies.reportProgress({
      runId: request.runId,
      phase: "reading",
      completed: 0,
      total: 0,
    });

    const snapshot = yield* dependencies.readEvidence(request).pipe(
      Effect.filterOrFail(
        (evidence) => isValidSnapshot(request, evidence),
        () => new WorkSuggestionError({ reason: "invalidResult" })
      )
    );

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

      const { classify } = yield* classifier;

      const classified = yield* Effect.result(
        classify(candidate, request).pipe(
          Effect.flatMap((reply) =>
            Schema.decodeUnknownEffect(
              offeredClassification(candidate, request)
            )(reply).pipe(
              Effect.mapError(
                // oxlint-disable-next-line anti-slop-effect/require-cause-when-narrowing -- Unrecognized catalog IDs map to invalidResult so the block falls back to unclassified.
                () => new WorkSuggestionError({ reason: "invalidResult" })
              )
            )
          )
        )
      );

      if (Result.isFailure(classified)) {
        if (!blockFailures.has(classified.failure.reason)) {
          return yield* classified.failure;
        }

        unclassifiedBlocks += 1;
        lastBlockFailure = classified.failure;
      }

      const classification = Result.isSuccess(classified)
        ? classified.success
        : { projectId: null, activityId: null };

      const suggestion: GeneratedSuggestion = {
        id: `${request.runId}:${candidate.id}`,
        interval: candidate.interval,
        evidence: candidate.evidence,
        projectId: classification.projectId,
        activityId: classification.activityId,
      };

      const previous = proposals.at(-1);

      if (previous && canMerge(previous, suggestion, snapshot)) {
        proposals[proposals.length - 1] = {
          ...previous,
          interval: {
            start: previous.interval.start,
            end: suggestion.interval.end,
          },
          evidence: [...previous.evidence, ...suggestion.evidence],
        };
      } else {
        proposals.push(suggestion);
      }
    }

    // If a run classifies nothing, it fails. Thus it stores nothing, and the next run tries again. If
    // all blocks fail without a reason that the interface can explain, it is a defect.
    if (unclassifiedBlocks === candidates.length && lastBlockFailure !== null) {
      return yield* lastBlockFailure.reason === "failed"
        ? Effect.die(lastBlockFailure)
        : lastBlockFailure;
    }

    dependencies.reportProgress({
      runId: request.runId,
      phase: "complete",
      completed: candidates.length,
      total: candidates.length,
    });

    return {
      end: snapshot.range.end,
      suggestions: proposals,
    };
  }
);
