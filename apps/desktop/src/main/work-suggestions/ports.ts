import type {
  WorkSuggestionError,
  WorkSuggestionProgress,
  WorkSuggestionRequest,
  WorkSuggestionResult,
} from "@recount/app-ui/host";
import type { Effect } from "effect";
import { Context } from "effect";

/** Local generation supplied by the application runtime, scoped to each run. */
export class WorkSuggestionGeneration extends Context.Service<
  WorkSuggestionGeneration,
  {
    readonly generate: (
      request: WorkSuggestionRequest,
      reportProgress: (progress: WorkSuggestionProgress) => void
    ) => Effect.Effect<WorkSuggestionResult, WorkSuggestionError>;
  }
>()("@recount/desktop/WorkSuggestionGeneration") {}
