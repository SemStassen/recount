import { Cause, Effect, Exit, Fiber, Option, Schedule } from "effect";
import { Atom } from "effect/reactivity";
import type { AtomRegistry } from "effect/reactivity";

import type {
  WorkSuggestionDayKey,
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
      readonly key: WorkSuggestionDayKey;
      readonly progress: WorkSuggestionProgress | null;
    }
  | {
      readonly kind: "cancelling";
      readonly runId: string;
      readonly key: WorkSuggestionDayKey;
      readonly error: FailureReason | null;
    }
  | {
      readonly kind: "failed";
      readonly key: WorkSuggestionDayKey;
      readonly reason: FailureReason;
    };

/** The host runs one generation at a time, whichever day it is for. */
export const workSuggestionGenerationAtom = Atom.make<Generation>({
  kind: "idle",
}).pipe(Atom.keepAlive);

const workSuggestionDayAtoms = Atom.family((host: WorkSuggestions) =>
  // Plain-object keys compare structurally, so equal bounds share one atom.
  Atom.family((key: WorkSuggestionDayKey) =>
    Atom.make(host.getDay(key).pipe(Effect.tapDefect(Effect.logError)))
  )
);

/** A stored day as the host last returned it; generation and review steps refresh it. */
export const workSuggestionDayAtom = (
  host: WorkSuggestions,
  { workspaceId, start, end }: WorkSuggestionDayKey
) => workSuggestionDayAtoms(host)({ workspaceId, start, end });

const failureReason = (
  cause: Cause.Cause<WorkSuggestionError>
): FailureReason =>
  Option.getOrUndefined(Cause.findErrorOption(cause))?.reason ?? "failed";

/** Starts a run; false when another run held the host, so nothing was generated. */
export async function generateWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions,
  request: Omit<WorkSuggestionRequest, "runId">
) {
  const generation = registry.get(workSuggestionGenerationAtom);

  if (generation.kind === "generating" || generation.kind === "cancelling") {
    return false;
  }

  const runId = crypto.randomUUID();

  const key = {
    workspaceId: request.workspaceId,
    start: request.start,
    end: request.end,
  };

  registry.set(workSuggestionGenerationAtom, {
    kind: "generating",
    runId,
    key,
    progress: null,
  });

  // Progress is best-effort; a failed poll leaves the last known value.
  const progressPolling = Effect.runFork(
    host.progress(runId).pipe(
      Effect.tap((progress) =>
        Effect.sync(() => {
          registry.update(workSuggestionGenerationAtom, (pending) => {
            if (
              pending.kind !== "generating" ||
              pending.runId !== runId ||
              progress.runId !== runId ||
              // Keep the same state object while progress stands still to avoid re-renders.
              (pending.progress?.phase === progress.phase &&
                pending.progress.completed === progress.completed &&
                pending.progress.total === progress.total)
            ) {
              return pending;
            }

            return { ...pending, progress };
          });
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

  // The host stores a finished run even when this window abandoned it.
  if (Exit.isSuccess(exit)) {
    registry.refresh(workSuggestionDayAtom(host, key));
  }

  const reason = Exit.isSuccess(exit) ? null : failureReason(exit.cause);

  // A background run holds the host; the caller adds the remaining time once it is done.
  const isBusyElsewhere = reason === "busy" && request.scope === "remaining";

  registry.update(workSuggestionGenerationAtom, (pending): Generation => {
    if (
      (pending.kind !== "generating" && pending.kind !== "cancelling") ||
      pending.runId !== runId
    ) {
      return pending;
    }

    // Completion proves host cleanup finished.
    if (pending.kind === "cancelling" || reason === null) {
      return { kind: "idle" };
    }

    return reason === "cancelled" || isBusyElsewhere
      ? { kind: "idle" }
      : { kind: "failed", key, reason };
  });

  return !isBusyElsewhere;
}

export async function cancelWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions
) {
  const generation = registry.get(workSuggestionGenerationAtom);

  if (
    generation.kind !== "generating" &&
    !(generation.kind === "cancelling" && generation.error !== null)
  ) {
    return;
  }

  const cancelling: Generation = {
    kind: "cancelling",
    runId: generation.runId,
    key: generation.key,
    error: null,
  };

  registry.set(workSuggestionGenerationAtom, cancelling);

  const exit = await Effect.runPromiseExit(host.cancel(generation.runId));

  registry.update(workSuggestionGenerationAtom, (current): Generation => {
    if (current !== cancelling) {
      return current;
    }

    return Exit.isSuccess(exit)
      ? { kind: "idle" }
      : { ...cancelling, error: failureReason(exit.cause) };
  });
}
