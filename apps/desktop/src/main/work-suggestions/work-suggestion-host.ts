import { WorkSuggestionError } from "@recount/app-ui/host";
import type {
  WorkSuggestionDay,
  WorkSuggestions,
  WorkSuggestionProgress,
} from "@recount/app-ui/host";
import {
  Cause,
  Context,
  DateTime,
  Effect,
  Exit,
  Fiber,
  Latch,
  Layer,
} from "effect";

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
   * Runs one generation at a time and stores its result. A run continues when the window navigates.
   * If the window that started the run closes, the run stops.
   */
  static readonly layer = Layer.effect(
    WorkSuggestionHost,
    Effect.gen(function* () {
      const workSuggestionGeneration = yield* WorkSuggestionGeneration;
      const workSuggestionStore = yield* WorkSuggestionStore;
      const owner = yield* Effect.scope;

      let active:
        | {
            runId: string;
            fiber: Fiber.Fiber<WorkSuggestionDay, WorkSuggestionError>;
            settled: Latch.Latch;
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
                const stored = yield* workSuggestionStore.get(
                  request.workspaceId
                );

                const from = generationStart(
                  stored,
                  request.period,
                  request.scope
                );

                if (DateTime.isGreaterThanOrEqualTo(from, request.period.end)) {
                  return dayView(stored, request);
                }

                const range = { start: from, end: request.period.end };

                const result = yield* workSuggestionGeneration.generate(
                  { ...request, period: range },
                  (value) => {
                    progress = value;
                  }
                );

                const timeline = yield* workSuggestionStore.update(
                  request.workspaceId,
                  (current) => withGeneratedSuggestions(current, result, range)
                );

                return dayView(timeline, request);
              });

              const settled = yield* Latch.make();

              const fiber = yield* operation.pipe(
                Effect.interruptible,
                Effect.forkIn(owner)
              );

              active = { runId: request.runId, fiber, settled };

              return yield* restore(
                Effect.gen(function* () {
                  const exit = yield* Fiber.await(fiber);

                  if (
                    Exit.isFailure(exit) &&
                    Cause.hasInterruptsOnly(exit.cause)
                  ) {
                    return yield* new WorkSuggestionError({
                      reason: "cancelled",
                    });
                  }

                  return yield* exit;
                })
              ).pipe(
                Effect.onInterrupt(() => Fiber.interrupt(fiber)),
                Effect.ensuring(
                  Effect.gen(function* () {
                    if (active?.fiber === fiber) {
                      active = undefined;
                    }

                    yield* settled.open;
                  })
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
          workSuggestionStore
            .get(dayRange.workspaceId)
            .pipe(Effect.map((timeline) => dayView(timeline, dayRange))),
        recordDecision: (dayRange, decision) =>
          workSuggestionStore
            .update(dayRange.workspaceId, (current) =>
              applyDecision(current, decision)
            )
            .pipe(Effect.map((timeline) => dayView(timeline, dayRange))),
        cancel: Effect.fn("WorkSuggestionHost.cancel")(function* (runId) {
          const run = active;

          if (run?.runId === runId) {
            yield* Fiber.interrupt(run.fiber);
            // Acknowledgement includes releasing the host's busy state.
            yield* run.settled.await;
          }
        }),
      });
    })
  );
}
