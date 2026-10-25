import type {
  WorkEvidence,
  WorkSuggestion,
  WorkSuggestionError,
  WorkSuggestionProgress,
  WorkSuggestionRequest,
} from "@recount/app-ui/host";
import type { Effect } from "effect";
import { Context } from "effect";

/** A suggestion as one run proposed it, before the day's minimum length and decisions apply. */
export interface GeneratedSuggestion extends WorkSuggestion {
  readonly evidence: ReadonlyArray<WorkEvidence>;
}

/** One generation run's output, before it joins the day's earlier decisions. */
export interface WorkSuggestionResult {
  /** Where the evidence read ended; it stops short of activity still being recorded. */
  readonly end: number;
  /** Merged and in order, the last one possibly still in progress at `end`. */
  readonly suggestions: ReadonlyArray<GeneratedSuggestion>;
  /** Set when the classifier failed on every block, with the reason it gave. */
  readonly failure: WorkSuggestionError | null;
}

interface WorkSuggestionGenerationShape {
  readonly generate: (
    request: WorkSuggestionRequest,
    reportProgress: (progress: WorkSuggestionProgress) => void
  ) => Effect.Effect<WorkSuggestionResult, WorkSuggestionError>;
}

/** Local generation supplied by the main process, scoped to each run. */
export class WorkSuggestionGeneration extends Context.Service<
  WorkSuggestionGeneration,
  WorkSuggestionGenerationShape
>()("@recount/desktop/WorkSuggestionGeneration") {}
