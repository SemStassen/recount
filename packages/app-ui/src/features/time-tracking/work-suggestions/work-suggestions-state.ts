import { Cause, Effect, Exit, Fiber, Option, Schedule } from "effect";
import { Atom } from "effect/reactivity";
import type { AtomRegistry } from "effect/reactivity";

import type {
  WorkSuggestion,
  WorkSuggestionError,
  WorkSuggestionProgress,
  WorkSuggestionRequest,
  WorkSuggestions,
} from "#host/work-suggestions.ts";

type FailureReason = WorkSuggestionError["reason"];

type Generation =
  | { readonly kind: "idle" }
  | {
      readonly kind: "generating";
      readonly runId: string;
      readonly progress: WorkSuggestionProgress | null;
    }
  | {
      readonly kind: "cancelling";
      readonly runId: string;
      readonly error: FailureReason | null;
    }
  | { readonly kind: "failed"; readonly reason: FailureReason };

interface WorkSuggestionsState {
  readonly generation: Generation;
  readonly suggestions: ReadonlyArray<WorkSuggestion>;
}

/** Shared in-memory list and host execution state; nothing is persisted. */
export const workSuggestionsAtom = Atom.make<WorkSuggestionsState>({
  generation: { kind: "idle" },
  suggestions: [],
}).pipe(Atom.keepAlive);

const failureReason = (
  cause: Cause.Cause<WorkSuggestionError>
): FailureReason =>
  Option.getOrUndefined(Cause.findErrorOption(cause))?.reason ?? "failed";

export async function generateWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions,
  request: Omit<WorkSuggestionRequest, "runId">
) {
  const { generation } = registry.get(workSuggestionsAtom);

  if (generation.kind === "generating" || generation.kind === "cancelling") {
    return;
  }

  const runId = crypto.randomUUID();

  registry.update(workSuggestionsAtom, (current): WorkSuggestionsState => ({
    ...current,
    generation: { kind: "generating", runId, progress: null },
  }));

  // Progress is best-effort; a failed poll leaves the last known value.
  const progressPolling = Effect.runFork(
    host.progress(runId).pipe(
      Effect.tap((progress) =>
        Effect.sync(() => {
          registry.update(
            workSuggestionsAtom,
            (current): WorkSuggestionsState => {
              const pending = current.generation;

              if (
                pending.kind !== "generating" ||
                pending.runId !== runId ||
                progress.runId !== runId ||
                // Keep the same state object while progress stands still to avoid re-renders.
                (pending.progress?.phase === progress.phase &&
                  pending.progress.completed === progress.completed &&
                  pending.progress.total === progress.total)
              ) {
                return current;
              }

              return { ...current, generation: { ...pending, progress } };
            }
          );
        })
      ),
      Effect.ignore,
      Effect.repeat(Schedule.spaced("1 second"))
    )
  );

  const exit = await Effect.runPromiseExit(
    host.generate({ ...request, runId })
  );

  await Effect.runPromise(Fiber.interrupt(progressPolling));

  registry.update(workSuggestionsAtom, (current): WorkSuggestionsState => {
    const pending = current.generation;

    if (
      (pending.kind !== "generating" && pending.kind !== "cancelling") ||
      pending.runId !== runId
    ) {
      return current;
    }

    // Completion proves host cleanup finished, but an abandoned result cannot publish.
    if (pending.kind === "cancelling") {
      return { ...current, generation: { kind: "idle" } };
    }

    if (Exit.isSuccess(exit) && exit.value.runId === runId) {
      return {
        generation: { kind: "idle" },
        suggestions: exit.value.suggestions,
      };
    }

    const reason = Exit.isFailure(exit)
      ? failureReason(exit.cause)
      : "invalidResult";

    return {
      ...current,
      generation:
        reason === "cancelled" ? { kind: "idle" } : { kind: "failed", reason },
    };
  });
}

export async function cancelWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions
) {
  const { generation } = registry.get(workSuggestionsAtom);

  if (
    generation.kind !== "generating" &&
    !(generation.kind === "cancelling" && generation.error !== null)
  ) {
    return;
  }

  const cancelling: Generation = {
    kind: "cancelling",
    runId: generation.runId,
    error: null,
  };

  registry.update(workSuggestionsAtom, (current): WorkSuggestionsState => ({
    ...current,
    generation: cancelling,
  }));

  const exit = await Effect.runPromiseExit(host.cancel(generation.runId));

  registry.update(workSuggestionsAtom, (current): WorkSuggestionsState =>
    current.generation === cancelling
      ? {
          ...current,
          generation: Exit.isSuccess(exit)
            ? { kind: "idle" }
            : { ...cancelling, error: failureReason(exit.cause) },
        }
      : current
  );
}

export function clearWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions
) {
  void cancelWorkSuggestions(registry, host);
  // Keep the cancellation gate across view changes until the host releases its run.
  registry.update(workSuggestionsAtom, (current): WorkSuggestionsState => ({
    generation:
      current.generation.kind === "failed"
        ? { kind: "idle" }
        : current.generation,
    suggestions: [],
  }));
}
