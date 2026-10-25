import { WorkSuggestionError } from "@recount/app-ui/host";
import type {
  WorkSuggestionDay,
  WorkSuggestions,
  WorkSuggestionProgress,
} from "@recount/app-ui/host";
import {
  Cause,
  Clock,
  Context,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Layer,
} from "effect";

import { WorkSuggestionGeneration } from "./ports.ts";
import { applyReview } from "./work-suggestion-review.ts";
import { WorkSuggestionStore } from "./work-suggestion-store.ts";
import {
  dayView,
  generationStart,
  withGeneratedSuggestions,
} from "./work-suggestion-timeline.ts";

export class WorkSuggestionHost extends Context.Service<
  WorkSuggestionHost,
  Omit<WorkSuggestions, "onDayChanged">
>()("@recount/desktop/WorkSuggestionHost") {
  /**
   * One generation owner and the only writer of reviewed days; adapters supply local work,
   * never a client command executor. A run is stored before it completes, so its result
   * survives the window that asked for it.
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
            settled: Deferred.Deferred<boolean>;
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
                const stored = yield* store.read(request.workspaceId, request);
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

                const timeline = yield* store.update(
                  request.workspaceId,
                  range,
                  (current) => withGeneratedSuggestions(current, result, range)
                );

                // A run that classified nothing reports why while its blocks wait to be retried.
                if (
                  result.failure !== null &&
                  timeline.retry !== null &&
                  timeline.retry.at >= from &&
                  timeline.retry.at < request.end
                ) {
                  return yield* result.failure;
                }

                return dayView(timeline, request);
              });

              const settled = yield* Deferred.make<boolean>();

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
                  }).pipe(Effect.andThen(Deferred.succeed(settled, true)))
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
        getDay: (key) =>
          store
            .read(key.workspaceId, key)
            .pipe(Effect.map((timeline) => dayView(timeline, key))),
        review: (key, review) =>
          Effect.gen(function* () {
            const now = yield* Clock.currentTimeMillis;

            const timeline = yield* store.update(
              key.workspaceId,
              key,
              (current) => applyReview(current, key, review, now)
            );

            return dayView(timeline, key);
          }),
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
