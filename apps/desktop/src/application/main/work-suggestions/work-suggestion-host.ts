import { WorkSuggestionError } from "@recount/app-ui/host";
import type {
  WorkSuggestions,
  WorkSuggestionProgress,
  WorkSuggestionResult,
} from "@recount/app-ui/host";
import { Cause, Context, Deferred, Effect, Exit, Fiber, Layer } from "effect";

import { WorkSuggestionGeneration } from "./ports.ts";

export class WorkSuggestionHost extends Context.Service<
  WorkSuggestionHost,
  WorkSuggestions
>()("@recount/desktop/WorkSuggestionHost") {
  /** One generation owner; adapters supply local work, never a client command executor. */
  static readonly layer = Layer.effect(
    WorkSuggestionHost,
    Effect.gen(function* () {
      const generation = yield* WorkSuggestionGeneration;
      const owner = yield* Effect.scope;

      let active:
        | {
            runId: string;
            fiber: Fiber.Fiber<WorkSuggestionResult, WorkSuggestionError>;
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

              const operation = generation
                .generate(request, (value) => {
                  progress = value;
                })
                .pipe(
                  Effect.timeout("5 minutes"),
                  Effect.mapError((error) =>
                    error instanceof WorkSuggestionError
                      ? error
                      : new WorkSuggestionError({ reason: "failed" })
                  )
                );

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
