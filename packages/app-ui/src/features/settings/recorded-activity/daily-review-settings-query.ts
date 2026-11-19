import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import type { WorkSuggestions } from "#host/work-suggestions.ts";

export const dailyReviewSettingsQuery = Atom.family(
  (operations: WorkSuggestions) =>
    Atom.make(operations.getSettings.pipe(Effect.tapDefect(Effect.logError)))
);
