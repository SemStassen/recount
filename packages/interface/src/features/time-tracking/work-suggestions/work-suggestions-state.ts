import { Effect, Exit } from "effect";
import { Atom } from "effect/reactivity";
import type { AtomRegistry } from "effect/reactivity";

import type {
  WorkSuggestion,
  WorkSuggestionRequest,
  WorkSuggestions,
} from "#platform/work-suggestions.ts";

/** Shared in-memory list for the controls and lane; nothing is persisted. */
export const workSuggestionsAtom = Atom.make<{
  readonly runId: string | null;
  readonly suggestions: ReadonlyArray<WorkSuggestion>;
}>({ runId: null, suggestions: [] });

export async function generateWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions,
  request: Omit<WorkSuggestionRequest, "runId">
) {
  if (registry.get(workSuggestionsAtom).runId !== null) {
    return;
  }

  const runId = crypto.randomUUID();

  registry.update(workSuggestionsAtom, (current) => ({ ...current, runId }));

  const exit = await Effect.runPromiseExit(
    host.generate({ ...request, runId })
  );

  // Clearing or cancelling invalidates the run before a late response can publish.
  registry.update(workSuggestionsAtom, (current) =>
    current.runId === runId
      ? {
          runId: null,
          suggestions:
            Exit.isSuccess(exit) && exit.value.runId === runId
              ? exit.value.suggestions
              : current.suggestions,
        }
      : current
  );
}

export function cancelWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions
) {
  const current = registry.get(workSuggestionsAtom);

  if (current.runId !== null) {
    registry.set(workSuggestionsAtom, { ...current, runId: null });
    void Effect.runPromiseExit(host.cancel(current.runId));
  }
}

export function clearWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions
) {
  cancelWorkSuggestions(registry, host);
  registry.set(workSuggestionsAtom, { runId: null, suggestions: [] });
}
