import type {
  WorkSuggestion,
  WorkSuggestionError,
  WorkSuggestionProgress,
  WorkSuggestionRequest,
} from "@recount/app-ui/host";
import type { DateTime, Effect } from "effect";
import { Context } from "effect";

import type { WorkEvidence } from "../recorder/recording-engine.ts";

export interface GeneratedSuggestion extends WorkSuggestion {
  readonly evidence: ReadonlyArray<WorkEvidence>;
}

export interface WorkSuggestionResult {
  /** Where the evidence read ended. It stops before activity that the Recorder still records. */
  readonly end: DateTime.Utc;
  /** Merged and in order. The last one can still be in progress at `end`. */
  readonly suggestions: ReadonlyArray<GeneratedSuggestion>;
}

interface WorkSuggestionGenerationShape {
  readonly generate: (
    request: WorkSuggestionRequest,
    reportProgress: (progress: WorkSuggestionProgress) => void
  ) => Effect.Effect<WorkSuggestionResult, WorkSuggestionError>;
}

export class WorkSuggestionGeneration extends Context.Service<
  WorkSuggestionGeneration,
  WorkSuggestionGenerationShape
>()("@recount/desktop/WorkSuggestionGeneration") {}
