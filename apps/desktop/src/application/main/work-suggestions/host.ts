import { WorkSuggestionError } from "@recount/app-ui/host";
import type {
  WorkSuggestions,
  WorkSuggestionProgress,
  WorkSuggestionRequest,
  WorkSuggestionResult,
} from "@recount/app-ui/host";
import {
  Cause,
  ConfigProvider,
  Context,
  DateTime,
  Deferred,
  Effect,
  Exit,
  Fiber,
  FileSystem,
  Layer,
  Predicate,
} from "effect";
import { ChildProcessSpawner } from "effect/process";

import { RecorderConnection } from "../../../shared/recorder-connection/client.ts";
import { acquireAppleWorkClassifier } from "./apple-work-classifier.ts";
import { generateWorkSuggestions } from "./workflow.ts";

interface LocalGenerationAdapter {
  readonly generate: (
    request: WorkSuggestionRequest,
    progress: (value: WorkSuggestionProgress) => void
  ) => Effect.Effect<WorkSuggestionResult, WorkSuggestionError>;
}

export class WorkSuggestionHost extends Context.Service<
  WorkSuggestionHost,
  WorkSuggestions
>()("@recount/desktop/WorkSuggestionHost") {
  /** One generation owner; adapters supply local work, never a client command executor. */
  static readonly make = (adapter: LocalGenerationAdapter) =>
    Effect.gen(function* () {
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

              const operation = adapter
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
    });

  static readonly layer = (classifierPath: string) =>
    Layer.effect(
      WorkSuggestionHost,
      Effect.gen(function* () {
        const recorder = yield* RecorderConnection;

        const classifierContext = (yield* Effect.context<
          FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner
        >()).pipe(
          Context.pick(
            FileSystem.FileSystem,
            ChildProcessSpawner.ChildProcessSpawner,
            ConfigProvider.ConfigProvider
          )
        );

        return yield* WorkSuggestionHost.make({
          generate: (request, progress) =>
            Effect.gen(function* () {
              const classifier = yield* acquireAppleWorkClassifier(
                classifierPath
              ).pipe(Effect.provideContext(classifierContext));

              return yield* generateWorkSuggestions(request, {
                readEvidence: () =>
                  Effect.gen(function* () {
                    // Freeze today's snapshot at run start; never infer the future tail of a day.
                    const end = Math.min(
                      request.end,
                      DateTime.toEpochMillis(yield* DateTime.now)
                    );

                    if (end <= request.start) {
                      return {
                        start: request.start,
                        end: request.start,
                        observations: [],
                      };
                    }

                    return yield* recorder
                      .getRecordedActivityEvidence({
                        query: { start: request.start, end },
                      })
                      .pipe(
                        Effect.mapError((error) => {
                          if (
                            Predicate.isTagged(
                              error,
                              "desktop/RecordedActivityEvidenceError"
                            )
                          ) {
                            return new WorkSuggestionError({
                              reason: error.reason,
                            });
                          }

                          if (
                            Predicate.isTagged(
                              error,
                              "host/RecordedActivityHistoryUnavailableError"
                            ) &&
                            error.reason === "disabled"
                          ) {
                            return new WorkSuggestionError({
                              reason: "disabled",
                            });
                          }

                          return new WorkSuggestionError({
                            reason: "historyUnavailable",
                          });
                        })
                      );
                  }),
                classify: (candidate, scope) =>
                  classifier.classify(candidate, scope),
                progress,
              });
            }).pipe(Effect.scoped),
        });
      })
    );
}
