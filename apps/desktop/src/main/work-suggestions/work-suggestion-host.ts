import { WorkSuggestionError } from "@recount/app-ui/host";
import type {
  WorkSuggestionDay,
  WorkSuggestions,
  WorkSuggestionProgress,
} from "@recount/app-ui/host";
import { Cause, Context, Deferred, Effect, Exit, Fiber, Layer } from "effect";

import { WorkSuggestionGeneration } from "./ports.ts";
import { WorkSuggestionStore } from "./work-suggestion-store.ts";
import {
  applyDecision,
  dayView,
  generationStart,
  withGeneratedSuggestions,
} from "./work-suggestion-timeline.ts";

interface WorkSuggestionHostShape {
  readonly generate: WorkSuggestions["generate"];
  readonly progress: WorkSuggestions["progress"];
  readonly cancel: WorkSuggestions["cancel"];
  readonly listForDay: WorkSuggestions["listForDay"];
  readonly recordDecision: WorkSuggestions["recordDecision"];
}

export class WorkSuggestionHost extends Context.Service<
  WorkSuggestionHost,
  WorkSuggestionHostShape
>()("@recount/desktop/WorkSuggestionHost") {
  /**
   * Runs one generation at a time and stores its result. A run continues while the window
   * navigates; closing the window that started it cancels it.
   */
  static readonly layer = Layer.effect(
    WorkSuggestionHost,
    Effect.gen(function* () {
      const generation = yield* WorkSuggestionGeneration;
      const store = yield* WorkSuggestionStore;
      const owner = yield* Effect.scope;

      let active:
        | {
            runId: string;
            fiber: Fiber.Fiber<WorkSuggestionDay, WorkSuggestionError>;
            settled: Deferred.Deferred<void>;
          }
        | undefined;

      let progress: WorkSuggestionProgress | undefined;

      return WorkSuggestionHost.of({
        generate: (request) =>
          Effect.uninterruptibleMask((restore) =>
            Effect.gen(function* () {
              if (active) {
                return yield* new WorkSuggestionError({ reason: "busy" });
              }

              progress = {
                runId: request.runId,
                phase: "reading",
                completed: 0,
                total: 0,
              };

              const operation = Effect.gen(function* () {
                const stored = yield* store.get(request.workspaceId);
                const from = generationStart(stored, request, request.scope);
                const range = { start: from, end: request.end };

                if (from >= request.end) {
                  return dayView(stored, request);
                }

                const result = yield* generation.generate(
                  { ...request, start: from },
                  (value) => {
                    progress = value;
                  }
                );

                // A run that classified nothing stores nothing, so the next run tries again.
                if (result.failure !== null) {
                  return yield* result.failure;
                }

                const timeline = yield* store.update(
                  request.workspaceId,
                  (current) => withGeneratedSuggestions(current, result, range)
                );

                return dayView(timeline, request);
              });

              // oxlint-disable-next-line typescript/no-invalid-void-type -- A void type argument on a call is valid; Oxlint only allows it on type references.
              const settled = yield* Deferred.make<void>();

              const fiber = yield* operation.pipe(
                Effect.interruptible,
                Effect.forkIn(owner)
              );

              active = { runId: request.runId, fiber, settled };

              return yield* restore(
                Fiber.await(fiber).pipe(
                  Effect.flatMap((exit) => {
                    if (
                      Exit.isFailure(exit) &&
                      Cause.hasInterruptsOnly(exit.cause)
                    ) {
                      return Effect.fail(
                        new WorkSuggestionError({ reason: "cancelled" })
                      );
                    }

                    return exit;
                  })
                )
              ).pipe(
                Effect.onInterrupt(() => Fiber.interrupt(fiber)),
                Effect.ensuring(
                  Effect.sync(() => {
                    if (active?.fiber === fiber) {
                      active = undefined;
                    }
                  }).pipe(Effect.andThen(Deferred.done(settled, Exit.void)))
                )
              );
            })
          ),
        progress: (runId) =>
          Effect.suspend(() =>
            progress?.runId === runId
              ? Effect.succeed(progress)
              : Effect.fail(new WorkSuggestionError({ reason: "cancelled" }))
          ),
        listForDay: (dayRange) =>
          store
            .get(dayRange.workspaceId)
            .pipe(Effect.map((timeline) => dayView(timeline, dayRange))),
        recordDecision: (dayRange, decision) =>
          store
            .update(dayRange.workspaceId, (current) =>
              applyDecision(current, decision)
            )
            .pipe(Effect.map((timeline) => dayView(timeline, dayRange))),
        cancel: (runId) =>
          Effect.gen(function* () {
            const run = active;

            if (run?.runId === runId) {
              yield* Fiber.interrupt(run.fiber);
              // Acknowledgement includes releasing the host's busy state.
              yield* Deferred.await(run.settled);
            }
          }),
      });
    })
  );
}
