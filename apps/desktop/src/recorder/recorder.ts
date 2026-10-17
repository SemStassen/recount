import type {
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
  RecordedActivityStatus,
} from "@recount/app-ui/host";
import {
  Cause,
  Context,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Layer,
  Semaphore,
  Scope,
} from "effect";

import { RecordedActivityEvidenceError } from "../shared/recorded-activity-contracts.ts";
import type {
  RecordedActivityEvidence,
  RecordedActivityEvidenceQuery,
} from "../shared/recorded-activity-contracts.ts";
import { CollectorSessionSource } from "./collector-session.ts";
import type {
  CaptureAccessMode,
  CollectorSession,
  CaptureSession,
  CollectorFailure,
} from "./collector-session.ts";
import { RecorderError } from "./errors.ts";
import type { RecorderPreferenceStoreError } from "./errors.ts";
import { RecorderPreferenceStore } from "./preference-store.ts";

interface RecorderOptions {
  readonly recoveryAttempts?: number;
  readonly recoveryDelay?: number;
}

interface RecorderState {
  captureEnabled: boolean;
  shuttingDown: boolean;
  sleeping: boolean;
  locked: boolean;
  recoveryAttempts: number;
}

interface CaptureAttempt {
  readonly scope: Scope.Closeable;
  readonly worker: Fiber.Fiber<void>;
}

/**
 * stopped → starting → running; acquisition failure or exit → failed.
 * Disable, sleep, lock, and shutdown retire an attempt to stopped.
 * History queries belong to the separate collector lifetime.
 */
type CaptureState =
  | { readonly phase: "stopped" | "failed" }
  | { readonly phase: "starting"; readonly attempt: CaptureAttempt }
  | {
      readonly phase: "running";
      readonly attempt: CaptureAttempt;
      readonly session: CaptureSession;
    };

type CollectorState =
  | { readonly phase: "stopped" | "failed" }
  | { readonly phase: "starting"; readonly attempt: CaptureAttempt }
  | {
      readonly phase: "running";
      readonly attempt: CaptureAttempt;
      readonly session: CollectorSession;
    };

interface RecorderShape {
  readonly run: Effect.Effect<void>;
  readonly getRecordedActivityEvidence: (
    query: RecordedActivityEvidenceQuery
  ) => Effect.Effect<
    RecordedActivityEvidence,
    RecorderError | RecordedActivityEvidenceError
  >;
  readonly getCaptureStatus: Effect.Effect<RecordedActivityStatus>;
  readonly setCaptureEnabled: (
    isEnabled: boolean
  ) => Effect.Effect<
    RecordedActivityStatus,
    RecorderError | RecorderPreferenceStoreError
  >;
  readonly retryCapture: Effect.Effect<RecordedActivityStatus, RecorderError>;
  readonly getRecordedActivitySummary: (
    query: RecordedActivitySummaryQuery
  ) => Effect.Effect<RecordedActivitySummary, RecorderError>;
  readonly handlePowerEvent: (
    event: "suspend" | "resume" | "lock-screen" | "unlock-screen"
  ) => Effect.Effect<void, RecorderError>;
  readonly shutdown: Effect.Effect<void>;
}

const awaitStopped = (retired: {
  readonly recovery: Fiber.Fiber<void> | undefined;
  readonly close: Effect.Effect<void>;
}) =>
  Effect.gen(function* () {
    if (retired.recovery) {
      yield* Fiber.interrupt(retired.recovery);
    }

    yield* retired.close;
  });

const makeRecorder = (options: RecorderOptions) =>
  Effect.gen(function* () {
    const storage = yield* RecorderPreferenceStore;
    const sessions = yield* CollectorSessionSource;
    const owner = yield* Effect.scope;
    const lock = yield* Semaphore.make(1);
    const intentLock = yield* Semaphore.make(1);
    const fatal = yield* Deferred.make<never>();
    let isRunning = false;

    // Capture belongs to this OS user and is independent of UI authentication.
    const state: RecorderState = {
      captureEnabled: (yield* storage.load)?.captureEnabled ?? false,
      shuttingDown: false,
      sleeping: false,
      locked: false,
      recoveryAttempts: 0,
    };

    let capture: CaptureState = { phase: "stopped" };
    let closing = Effect.void;
    let collector: CollectorState = { phase: "stopped" };
    let collectorRecovery: Fiber.Fiber<void> | undefined;
    let collectorRecoveries = 0;
    let collectorGeneration = 0;
    let pendingCaptureAccess: CaptureAccessMode = "check";

    const ensureOpen = Effect.suspend(() =>
      state.shuttingDown
        ? Effect.fail(new RecorderError({ reason: "shuttingDown" }))
        : Effect.void
    );

    const historyAvailability =
      (): RecordedActivityStatus["historyAvailability"] =>
        collector.phase === "running" ? "available" : "collectorUnavailable";

    const status = (): RecordedActivityStatus => ({
      captureEnabled: state.captureEnabled,
      captureState: capture.phase === "running" ? "ready" : capture.phase,
      historyAvailability: historyAvailability(),
    });

    const canCapture = () =>
      !state.shuttingDown &&
      !state.sleeping &&
      !state.locked &&
      state.captureEnabled;

    const canRecover = () => canCapture() && capture.phase === "failed";

    let recoveryFiber: Fiber.Fiber<void> | undefined;
    let recoveryGeneration = 0;

    const onDefect = (cause: Cause.Cause<unknown>) =>
      Cause.hasDies(cause)
        ? Deferred.failCause(
            fatal,
            Cause.fromReasons(cause.reasons.filter(Cause.isDieReason))
          ).pipe(
            Effect.flatMap((isFirst) =>
              isFirst
                ? Effect.logError("[recorder] fatal collector defect.", cause)
                : Effect.void
            )
          )
        : Effect.void;

    const startCollector = (): Effect.Effect<void> =>
      Effect.gen(function* () {
        const scope = yield* Scope.fork(owner);
        const generation = collectorGeneration;

        const worker = yield* Effect.gen(function* () {
          const session = yield* sessions.open.pipe(
            Effect.provideService(Scope.Scope, scope)
          );

          yield* lock.withPermit(
            Effect.gen(function* () {
              if (
                collector.phase !== "starting" ||
                collector.attempt.scope !== scope ||
                state.shuttingDown
              ) {
                return;
              }

              collector = {
                phase: "running",
                attempt: collector.attempt,
                session,
              };

              if (capture.phase === "failed") {
                capture = { phase: "stopped" };
              }

              yield* reconcileCapture();
            })
          );

          return yield* session.waitForFailure;
        }).pipe(
          Effect.onExit((exit) =>
            Effect.gen(function* () {
              const retired = yield* lock.withPermit(
                Effect.gen(function* () {
                  if (
                    !("attempt" in collector) ||
                    collector.attempt.scope !== scope
                  ) {
                    return null;
                  }

                  collector = { phase: "failed" };
                  const result = yield* stopCapture;

                  if (state.captureEnabled) {
                    capture = { phase: "failed" };
                  }

                  return result;
                })
              );

              if (retired) {
                yield* awaitStopped(retired);
              }

              yield* Scope.close(scope, exit);
            })
          ),
          Effect.catchTag("desktop/CollectorFailure", (error) =>
            Effect.gen(function* () {
              yield* Effect.logError("[recorder] history service failed.", {
                reason: error.reason,
                exitCode: error.exitCode,
              });
              yield* lock.withPermit(
                Effect.gen(function* () {
                  if (
                    state.shuttingDown ||
                    generation !== collectorGeneration ||
                    !error.retryable ||
                    collectorRecoveries >= (options.recoveryAttempts ?? 3)
                  ) {
                    return;
                  }

                  collectorRecoveries += 1;
                  collectorRecovery = yield* Effect.sleep(
                    (options.recoveryDelay ?? 1000) * collectorRecoveries
                  ).pipe(
                    Effect.andThen(
                      lock.withPermit(
                        Effect.gen(function* () {
                          collectorRecovery = undefined;

                          if (
                            !state.shuttingDown &&
                            generation === collectorGeneration &&
                            collector.phase === "failed"
                          ) {
                            yield* startCollector();
                          }
                        })
                      )
                    ),
                    Effect.tapCause(onDefect),
                    Effect.interruptible,
                    Effect.forkIn(owner)
                  );
                })
              );
            })
          ),
          Effect.tapCause(onDefect),
          Effect.interruptible,
          Effect.forkIn(owner)
        );

        collector = { phase: "starting", attempt: { scope, worker } };
      });

    // Transitions happen under lock. Slow acquisition, queries, and release run
    // outside it; attempt identity prevents retired work from publishing state.
    const startCapture = (access: CaptureAccessMode) =>
      Effect.gen(function* () {
        if (collector.phase !== "running") {
          return;
        }

        const currentCollector = collector;
        const scope = yield* Scope.fork(currentCollector.attempt.scope);
        const preceding = closing;

        const failed = (error: CollectorFailure) =>
          lock.withPermit(
            Effect.gen(function* () {
              if (!("attempt" in capture) || capture.attempt.scope !== scope) {
                return;
              }

              capture = { phase: "failed" };
              yield* Effect.logError("[recorder] collector failed.", {
                reason: error.reason,
                exitCode: error.exitCode,
              });

              if (error.retryable) {
                yield* scheduleRecovery;
              }
            })
          );

        const worker = yield* Effect.gen(function* () {
          yield* preceding;

          const session = yield* currentCollector.session
            .acquireCapture(access)
            .pipe(Effect.provideService(Scope.Scope, scope));

          yield* lock.withPermit(
            Effect.sync(() => {
              if (
                capture.phase === "starting" &&
                capture.attempt.scope === scope
              ) {
                capture = {
                  phase: "running",
                  attempt: capture.attempt,
                  session,
                };
              }
            })
          );

          return yield* session.waitForFailure;
        }).pipe(
          Effect.onExit((exit) => Scope.close(scope, exit)),
          // A release defect can accompany a typed failure. Preserve the defect
          // for the root owner instead of treating it as an operational failure.
          Effect.catchCauseIf(Cause.hasDies, (cause) =>
            onDefect(cause).pipe(
              Effect.andThen(
                Effect.failCause(
                  Cause.fromReasons<never>(
                    cause.reasons.filter(
                      (reason) => !Cause.isFailReason(reason)
                    )
                  )
                )
              )
            )
          ),
          Effect.catchTag("desktop/CollectorFailure", failed),
          Effect.tapCause(onDefect),
          Effect.interruptible,
          Effect.forkIn(owner)
        );

        capture = { phase: "starting", attempt: { scope, worker } };
      });

    // Invalidate immediately under lock, then join cleanup outside it. A new
    // attempt waits for the same cleanup before acquiring another session.
    const stopCapture = Effect.gen(function* () {
      const recovery = recoveryFiber;
      recoveryGeneration += 1;
      recoveryFiber = undefined;
      const previous = capture;
      capture = { phase: "stopped" };
      pendingCaptureAccess = "check";

      if ("attempt" in previous) {
        const preceding = closing;
        closing = yield* Effect.cached(
          Effect.gen(function* () {
            yield* preceding;
            yield* Fiber.interrupt(previous.attempt.worker);
            yield* Scope.close(previous.attempt.scope, Exit.void);
          }).pipe(Effect.tapCause(onDefect), Effect.uninterruptible)
        );
      }

      return { recovery, close: closing };
    });

    // An unexpected exit marks capture failed. Recovery waits, rechecks eligibility,
    // and reconciles capture under the same lock as enable/disable and power changes.
    const scheduleRecovery: Effect.Effect<void> = Effect.suspend(() => {
      if (
        !canRecover() ||
        state.recoveryAttempts >= (options.recoveryAttempts ?? 3)
      ) {
        return Effect.void;
      }

      state.recoveryAttempts += 1;
      const generation = recoveryGeneration;

      return Effect.sleep(
        (options.recoveryDelay ?? 1000) * state.recoveryAttempts
      ).pipe(
        Effect.andThen(
          lock.withPermit(
            Effect.gen(function* () {
              if (generation !== recoveryGeneration) {
                return;
              }

              recoveryFiber = undefined;

              if (!canRecover()) {
                return;
              }

              capture = { phase: "stopped" };
              yield* reconcileCapture();
            })
          )
        ),
        Effect.tapCause(onDefect),
        Effect.interruptible,
        Effect.forkIn(owner),
        Effect.tap((fiber) =>
          Effect.sync(() => {
            recoveryFiber = fiber;
          })
        ),
        Effect.asVoid
      );
    });

    const reconcileCapture = (access: CaptureAccessMode = "check") =>
      Effect.gen(function* () {
        if (isRunning && canCapture() && capture.phase === "stopped") {
          if (access === "request") {
            pendingCaptureAccess = "request";
          }

          if (collector.phase === "running") {
            const currentAccess = pendingCaptureAccess;
            pendingCaptureAccess = "check";
            yield* startCapture(currentAccess);
          }
        }
      });

    const getCaptureStatus = lock.withPermit(Effect.sync(status));

    const setCaptureEnabled = (isEnabled: boolean) =>
      intentLock
        .withPermit(
          Effect.gen(function* () {
            // Serialize intent changes across stop/save, without blocking status or power events.
            // Once accepted, a setting change finishes even if its RPC caller disconnects.
            if (!isEnabled) {
              const retired = yield* lock.withPermit(
                Effect.gen(function* () {
                  yield* ensureOpen;
                  state.captureEnabled = false;

                  return yield* stopCapture;
                })
              );

              yield* awaitStopped(retired);
            }

            yield* lock.withPermit(
              Effect.gen(function* () {
                if (isEnabled) {
                  yield* ensureOpen;
                }

                yield* storage.save({ captureEnabled: isEnabled });
                state.captureEnabled = isEnabled;
                state.recoveryAttempts = 0;
                yield* reconcileCapture("request");
              })
            );

            return yield* getCaptureStatus;
          })
        )
        .pipe(Effect.uninterruptible);

    const retryCapture = Effect.gen(function* () {
      let cleanup = Effect.void;
      let previousRecovery: Fiber.Fiber<void> | undefined;
      yield* lock.withPermit(
        Effect.gen(function* () {
          yield* ensureOpen;
          state.recoveryAttempts = 0;
          collectorRecoveries = 0;

          if (collector.phase === "failed") {
            collectorGeneration += 1;

            if (collectorRecovery) {
              previousRecovery = collectorRecovery;
              collectorRecovery = undefined;
            }

            yield* startCollector();
          }

          if (state.captureEnabled && capture.phase === "failed") {
            cleanup = awaitStopped(yield* stopCapture);
            yield* reconcileCapture("request");
          }
        })
      );

      if (previousRecovery) {
        yield* Fiber.interrupt(previousRecovery);
      }

      yield* cleanup;

      return yield* getCaptureStatus;
    }).pipe(Effect.uninterruptible);

    const queryHistory = <A, QueryError>(
      query: (session: CollectorSession) => Effect.Effect<A, QueryError>
    ): Effect.Effect<A, RecorderError | RecordedActivityEvidenceError> =>
      Effect.acquireUseRelease(
        lock.withPermit(
          Effect.suspend(() => {
            if (state.shuttingDown) {
              return Effect.fail(new RecorderError({ reason: "shuttingDown" }));
            }

            if (collector.phase !== "running") {
              return Effect.fail(
                new RecorderError({ reason: "screenpipeUnavailable" })
              );
            }

            return query(collector.session).pipe(
              Effect.forkIn(collector.attempt.scope)
            );
          })
        ),
        (fiber) =>
          Fiber.await(fiber).pipe(
            Effect.flatMap((exit) =>
              Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)
                ? Effect.fail(new RecorderError({ reason: "queryCancelled" }))
                : exit.pipe(
                    Effect.mapError((error) =>
                      error instanceof RecordedActivityEvidenceError
                        ? error
                        : new RecorderError({ reason: "screenpipeUnavailable" })
                    )
                  )
            )
          ),
        Fiber.interrupt
      );

    const getRecordedActivitySummary = (
      query: RecordedActivitySummaryQuery
    ): Effect.Effect<RecordedActivitySummary, RecorderError> =>
      queryHistory((session) => session.getRecordedActivitySummary(query)).pipe(
        Effect.mapError((error) =>
          error instanceof RecordedActivityEvidenceError
            ? new RecorderError({ reason: "screenpipeUnavailable" })
            : error
        )
      );

    const getRecordedActivityEvidence = (
      query: RecordedActivityEvidenceQuery
    ) => queryHistory((session) => session.getRecordedActivityEvidence(query));

    const shutdown = yield* Effect.cached(
      Effect.gen(function* () {
        state.shuttingDown = true;

        const retired = yield* lock.withPermit(
          Effect.gen(function* () {
            collectorGeneration += 1;
            const process = collector;
            collector = { phase: "stopped" };

            return {
              capture: yield* stopCapture,
              process,
              recovery: collectorRecovery,
            };
          })
        );

        if (retired.recovery) {
          yield* Fiber.interrupt(retired.recovery);
        }

        yield* awaitStopped(retired.capture);

        if ("attempt" in retired.process) {
          yield* Fiber.interrupt(retired.process.attempt.worker);
          yield* Scope.close(retired.process.attempt.scope, Exit.void);
        }
      }).pipe(Effect.uninterruptible)
    );

    const handlePowerEvent: RecorderShape["handlePowerEvent"] = (event) =>
      Effect.gen(function* () {
        let cleanup = Effect.void;
        yield* lock.withPermit(
          Effect.gen(function* () {
            yield* ensureOpen;

            if (event === "suspend") {
              state.sleeping = true;
            }

            if (event === "resume") {
              state.sleeping = false;
            }

            if (event === "lock-screen") {
              state.locked = true;
            }

            if (event === "unlock-screen") {
              state.locked = false;
            }

            if (canCapture()) {
              yield* reconcileCapture();
            } else {
              cleanup = awaitStopped(yield* stopCapture);
            }
          })
        );
        yield* cleanup;
      }).pipe(Effect.uninterruptible);

    const run = Effect.gen(function* () {
      yield* lock.withPermit(
        Effect.gen(function* () {
          if (isRunning) {
            return yield* Effect.die(
              new Error("Recorder.run already has an owner.")
            );
          }

          isRunning = true;

          return yield* startCollector();
        })
      );

      // The execution root observes worker defects; operational failures stay in status.
      return yield* Deferred.await(fatal);
    });

    yield* Effect.addFinalizer(() => shutdown);

    return {
      run,
      handlePowerEvent,
      getCaptureStatus,
      setCaptureEnabled,
      retryCapture,
      getRecordedActivitySummary,
      getRecordedActivityEvidence,
      shutdown,
    } satisfies RecorderShape;
  });

/** One serialization point for capture enablement, power state, and collector lifetime. */
export class Recorder extends Context.Service<Recorder, RecorderShape>()(
  "@recount/desktop/RecorderCoordinator"
) {
  static readonly layer = (options: RecorderOptions = {}) =>
    Layer.effect(Recorder, makeRecorder(options));
}
