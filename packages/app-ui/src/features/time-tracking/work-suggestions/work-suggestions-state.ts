import { Cause, Effect, Exit, Fiber, Option, Schedule } from "effect";
import { Atom } from "effect/reactivity";
import type { AtomRegistry } from "effect/reactivity";

import type {
  WorkSuggestionDayRange,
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
      readonly dayRange: WorkSuggestionDayRange;
      readonly progress: WorkSuggestionProgress | null;
    }
  | {
      readonly kind: "cancelling";
      readonly runId: string;
      readonly dayRange: WorkSuggestionDayRange;
    }
  | {
      readonly kind: "failed";
      readonly dayRange: WorkSuggestionDayRange;
      readonly reason: FailureReason;
    };

/** The host runs one generation at a time, whichever day it is for. */
export const workSuggestionGenerationAtom = Atom.make<Generation>({
  kind: "idle",
}).pipe(Atom.keepAlive);

const workSuggestionDayAtoms = Atom.family((host: WorkSuggestions) =>
  // Plain-object keys compare by structure, so equal bounds share one atom.
  Atom.family((dayRange: WorkSuggestionDayRange) =>
    Atom.make(host.listForDay(dayRange).pipe(Effect.tapDefect(Effect.logError)))
  )
);

/** A stored day as the host last returned it. Generation and review steps refresh it. */
export const workSuggestionDayAtom = (
  host: WorkSuggestions,
  { workspaceId, start, end }: WorkSuggestionDayRange
) => workSuggestionDayAtoms(host)({ workspaceId, start, end });

/** Starts a run if no run is in progress in this window. */
export async function generateWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions,
  request: Omit<WorkSuggestionRequest, "runId">
) {
  const generation = registry.get(workSuggestionGenerationAtom);

  if (generation.kind === "generating" || generation.kind === "cancelling") {
    return;
  }

  const runId = crypto.randomUUID();

  const dayRange = {
    workspaceId: request.workspaceId,
    start: request.start,
    end: request.end,
  };

  registry.set(workSuggestionGenerationAtom, {
    kind: "generating",
    runId,
    dayRange,
    progress: null,
  });

  // Progress is best-effort; a failed poll leaves the last known value.
  const progressPolling = Effect.runFork(
    Effect.gen(function* () {
      const progress = yield* host.progress(runId);

      registry.update(workSuggestionGenerationAtom, (pending) => {
        if (
          pending.kind !== "generating" ||
          pending.runId !== runId ||
          progress.runId !== runId ||
          // Keep the same state object while progress does not change, to prevent re-renders.
          (pending.progress?.phase === progress.phase &&
            pending.progress.completed === progress.completed &&
            pending.progress.total === progress.total)
        ) {
          return pending;
        }

        return { ...pending, progress };
      });
    }).pipe(Effect.ignore, Effect.repeat(Schedule.spaced("1 second")))
  );

  const exit = await Effect.runPromiseExit(
    host.generate({ ...request, runId })
  );

  await Effect.runPromise(Fiber.interrupt(progressPolling));

  // The host stored the run, also if this window moved to a different day.
  if (Exit.isSuccess(exit)) {
    registry.refresh(workSuggestionDayAtom(host, dayRange));
  }

  const reason = Exit.isSuccess(exit)
    ? null
    : (Option.getOrUndefined(Cause.findErrorOption(exit.cause))?.reason ??
      "failed");

  registry.update(workSuggestionGenerationAtom, (pending): Generation => {
    if (
      (pending.kind !== "generating" && pending.kind !== "cancelling") ||
      pending.runId !== runId
    ) {
      return pending;
    }

    // Completion proves that the host cleanup is finished.
    if (pending.kind === "cancelling" || reason === null) {
      return { kind: "idle" };
    }

    return reason === "cancelled"
      ? { kind: "idle" }
      : { kind: "failed", dayRange, reason };
  });
}

export async function cancelWorkSuggestions(
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions
) {
  const generation = registry.get(workSuggestionGenerationAtom);

  if (generation.kind !== "generating") {
    return;
  }

  const cancelling: Generation = {
    kind: "cancelling",
    runId: generation.runId,
    dayRange: generation.dayRange,
  };

  registry.set(workSuggestionGenerationAtom, cancelling);

  const exit = await Effect.runPromiseExit(host.cancel(generation.runId));

  registry.update(workSuggestionGenerationAtom, (current): Generation => {
    if (current !== cancelling) {
      return current;
    }

    // If a cancel request is lost, the run continues. Thus Cancel stays available.
    return Exit.isSuccess(exit) ? { kind: "idle" } : generation;
  });
}
