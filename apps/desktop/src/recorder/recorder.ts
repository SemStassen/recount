import type {
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
  RecordedActivityStatus,
} from "@recount/app-ui/host";
import type { Scope } from "effect";
import {
  Cause,
  Context,
  Effect,
  Exit,
  Fiber,
  Layer,
  Latch,
  Result,
  Semaphore,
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

// Capture resources belong to the collector's sequential capture loop.
interface CaptureState {
  readonly phase: "stopped" | "failed" | "starting" | "running";
}

type CollectorState =
  | { readonly phase: "stopped" | "starting" | "failed" }
  | {
      readonly phase: "running";
      readonly scope: Scope.Scope;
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

// Preserve every reason: Effect.orDie recovers a typed failure from a mixed
// Cause, which can discard a sibling cleanup defect in the pinned Effect version.
const fatalCause = <E>(cause: Cause.Cause<E>) =>
  Effect.failCause(
    Cause.fromReasons<never>(
      cause.reasons.map((reason) =>
        Cause.isFailReason(reason) ? Cause.makeDieReason(reason.error) : reason
      )
    )
  );

// Interrupting a fiber waits, but discards its Exit. Inspect it explicitly so
// cleanup defects cannot be mistaken for a successful stop.
const joinStopped = <A, E>(worker: Fiber.Fiber<A, E>) =>
  Effect.gen(function* () {
    yield* Fiber.interrupt(worker);
    const exit = yield* Fiber.await(worker);

    if (Exit.isFailure(exit) && Cause.hasDies(exit.cause)) {
      return yield* fatalCause(exit.cause);
    }

    return yield* Effect.void;
  });

const makeRecorder = (options: RecorderOptions) =>
  Effect.gen(function* () {
    const storage = yield* RecorderPreferenceStore;
    const sessions = yield* CollectorSessionSource;
    const owner = yield* Effect.scope;
    const lock = yield* Semaphore.make(1);
    const intentLock = yield* Semaphore.make(1);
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
    const captureChanged = yield* Latch.make();
    let captureAttempt: Fiber.Fiber<never, CollectorFailure> | undefined;
    let intentRevision = 0;
    let collector: CollectorState = { phase: "stopped" };
    let collectorWorker: Fiber.Fiber<void, CollectorFailure> | undefined;
    const collectorRetry = yield* Latch.make();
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

    const stopCapture = Effect.gen(function* () {
      capture = { phase: "stopped" };
      pendingCaptureAccess = "check";
      state.recoveryAttempts = 0;
      yield* captureChanged.open;
      const worker = captureAttempt;

      return { close: worker ? joinStopped(worker) : Effect.void };
    });

    const reconcileCapture = (access: CaptureAccessMode = "check") =>
      Effect.gen(function* () {
        if (canCapture() && capture.phase === "stopped") {
          if (access === "request") {
            pendingCaptureAccess = "request";
          }

          capture = { phase: "starting" };
          yield* captureChanged.open;
        }
      });

    const runCapture = (session: CollectorSession) =>
      Effect.gen(function* () {
        const worker = yield* lock.withPermit(
          Effect.gen(function* () {
            yield* captureChanged.close;

            if (!canCapture() || capture.phase === "failed") {
              return null;
            }

            const access = pendingCaptureAccess;
            pendingCaptureAccess = "check";
            capture = { phase: "starting" };

            const attempt = yield* Effect.gen(function* () {
              const acquired = yield* session.acquireCapture(access);
              yield* lock.withPermit(
                Effect.sync(() => {
                  if (canCapture() && capture.phase === "starting") {
                    capture = { phase: "running" };
                  }
                })
              );

              return yield* acquired.waitForFailure;
            }).pipe(
              Effect.scoped,
              Effect.interruptible,
              Effect.forkChild({ startImmediately: true })
            );

            captureAttempt = attempt;

            return attempt;
          })
        );

        if (!worker) {
          yield* captureChanged.await;

          return yield* Effect.void;
        }

        // Only the observation is raced. This owner always joins the actual
        // scoped attempt, including release, before it can start another one.
        const changed = yield* Fiber.await(worker).pipe(
          Effect.as(false),
          Effect.raceFirst(captureChanged.await.pipe(Effect.as(true))),
          Effect.ensuring(joinStopped(worker)),
          Effect.ensuring(
            lock.withPermit(
              Effect.sync(() => {
                captureAttempt = undefined;
              })
            )
          )
        );

        const exit = yield* Fiber.await(worker);

        if (Exit.isFailure(exit) && Cause.hasDies(exit.cause)) {
          return yield* Effect.failCause(exit.cause);
        }

        if (
          changed ||
          Exit.isSuccess(exit) ||
          Cause.hasInterrupts(exit.cause)
        ) {
          return yield* Effect.void;
        }

        const failure = Cause.findError(exit.cause);

        if (Result.isFailure(failure)) {
          return yield* Effect.failCause(failure.failure);
        }

        const error = failure.success;
        yield* Effect.logError("[recorder] capture failed.", {
          reason: error.reason,
          exitCode: error.exitCode,
        });

        const recover = yield* lock.withPermit(
          Effect.gen(function* () {
            if (!canCapture() || captureChanged.isOpen()) {
              return false;
            }

            capture = { phase: "failed" };

            if (
              !error.retryable ||
              state.recoveryAttempts >= (options.recoveryAttempts ?? 3)
            ) {
              return false;
            }

            state.recoveryAttempts += 1;
            yield* captureChanged.close;

            return true;
          })
        );

        if (recover) {
          yield* captureChanged.await.pipe(
            Effect.timeoutOrElse({
              duration:
                (options.recoveryDelay ?? 1000) * state.recoveryAttempts,
              orElse: () => Effect.void,
            })
          );
          yield* lock.withPermit(
            Effect.sync(() => {
              if (canCapture()) {
                capture = { phase: "stopped" };
              }
            })
          );
        }

        return yield* Effect.void;
      }).pipe(Effect.forever);

    // Each attempt owns acquisition, queries, and cleanup. Recovery cannot open
    // another collector until the preceding scoped attempt has completely closed.
    const runCollector = Effect.gen(function* () {
      let recoveries = 0;

      const beginAttempt = lock.withPermit(
        Effect.gen(function* () {
          if (state.shuttingDown) {
            return false;
          }

          if (collectorRetry.isOpen()) {
            recoveries = 0;
          }

          yield* collectorRetry.close;
          collector = { phase: "starting" };

          return true;
        })
      );

      const attempt = Effect.gen(function* () {
        const scope = yield* Effect.scope;
        const session = yield* sessions.open;
        yield* lock.withPermit(
          Effect.gen(function* () {
            if (state.shuttingDown) {
              return;
            }

            collector = { phase: "running", scope, session };

            if (capture.phase === "failed") {
              capture = { phase: "stopped" };
            }

            yield* reconcileCapture();
          })
        );

        return yield* Effect.acquireUseRelease(
          runCapture(session).pipe(Effect.interruptible, Effect.forkChild),
          (worker) =>
            session.waitForFailure.pipe(Effect.raceFirst(Fiber.join(worker))),
          joinStopped
        );
      }).pipe(
        Effect.onExit(() =>
          Effect.gen(function* () {
            const retired = yield* lock.withPermit(
              Effect.gen(function* () {
                collector = {
                  phase: state.shuttingDown ? "stopped" : "failed",
                };
                const result = yield* stopCapture;

                if (state.captureEnabled && !state.shuttingDown) {
                  capture = { phase: "failed" };
                }

                return result;
              })
            );

            yield* retired.close;
          })
        ),
        Effect.scoped,
        Effect.exit
      );

      while (!state.shuttingDown) {
        if (!(yield* beginAttempt)) {
          return yield* Effect.void;
        }

        const exit = yield* attempt;

        if (Exit.isSuccess(exit)) {
          return yield* Effect.void;
        }

        // Inspect the complete acquisition/use/cleanup result before considering
        // operational recovery. A typed failure must never hide a release defect.
        if (Cause.hasDies(exit.cause) || Cause.hasInterrupts(exit.cause)) {
          return yield* Effect.failCause(exit.cause);
        }

        const failure = Cause.findError(exit.cause);

        if (Result.isFailure(failure)) {
          return yield* Effect.failCause(failure.failure);
        }

        const error = failure.success;
        yield* Effect.logError("[recorder] history service failed.", {
          reason: error.reason,
          exitCode: error.exitCode,
        });

        if (error.retryable && recoveries < (options.recoveryAttempts ?? 3)) {
          recoveries += 1;
          yield* collectorRetry.await.pipe(
            Effect.timeoutOrElse({
              duration: (options.recoveryDelay ?? 1000) * recoveries,
              orElse: () => Effect.void,
            })
          );
        } else {
          yield* collectorRetry.await;
        }
      }

      return yield* Effect.void;
    });

    const getCaptureStatus = lock.withPermit(Effect.sync(status));

    const setCaptureEnabled = (isEnabled: boolean) =>
      Effect.gen(function* () {
        // Accept intent immediately. In particular Disable must inhibit capture
        // even when an earlier preference write is still pending.
        const accepted = yield* lock.withPermit(
          Effect.gen(function* () {
            yield* ensureOpen;
            intentRevision += 1;
            const revision = intentRevision;

            if (!isEnabled) {
              state.captureEnabled = false;
            }

            const stopped = isEnabled
              ? Effect.void
              : (yield* stopCapture).close;

            return { revision, stopped };
          })
        );

        yield* intentLock
          .withPermit(
            Effect.gen(function* () {
              if (accepted.revision !== intentRevision) {
                return;
              }

              yield* storage.save({ captureEnabled: isEnabled });
              yield* lock.withPermit(
                Effect.gen(function* () {
                  if (
                    accepted.revision !== intentRevision ||
                    state.shuttingDown
                  ) {
                    return;
                  }

                  state.captureEnabled = isEnabled;
                  state.recoveryAttempts = 0;

                  if (capture.phase === "failed") {
                    capture = { phase: "stopped" };
                  }

                  yield* reconcileCapture("request");
                })
              );
            })
          )
          .pipe(Effect.ensuring(accepted.stopped));

        return yield* getCaptureStatus;
      }).pipe(Effect.uninterruptible);

    const retryCapture = lock
      .withPermit(
        Effect.gen(function* () {
          yield* ensureOpen;
          state.recoveryAttempts = 0;

          if (collector.phase === "failed") {
            yield* collectorRetry.open;
          }

          if (capture.phase === "failed") {
            capture = { phase: "stopped" };
          }

          yield* reconcileCapture("request");

          return status();
        })
      )
      .pipe(Effect.uninterruptible);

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
              Effect.forkIn(collector.scope)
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
            collector = { phase: "stopped" };

            return yield* stopCapture;
          })
        );

        yield* retired.close.pipe(
          Effect.ensuring(
            Effect.gen(function* () {
              if (!collectorWorker) {
                return yield* Effect.void;
              }

              yield* Fiber.interrupt(collectorWorker);
              const exit = yield* Fiber.await(collectorWorker);

              if (
                Exit.isFailure(exit) &&
                !Cause.hasInterruptsOnly(exit.cause)
              ) {
                return yield* fatalCause(exit.cause);
              }

              return yield* Effect.void;
            })
          )
        );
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
              cleanup = (yield* stopCapture).close;
            }
          })
        );
        yield* cleanup;
      }).pipe(Effect.uninterruptible);

    const run = Effect.gen(function* () {
      const worker = yield* lock.withPermit(
        Effect.gen(function* () {
          if (isRunning) {
            return yield* Effect.die(
              new Error("Recorder.run already has an owner.")
            );
          }

          isRunning = true;

          collectorWorker = yield* runCollector.pipe(
            Effect.interruptible,
            Effect.forkIn(owner)
          );

          return collectorWorker;
        })
      );

      return yield* Fiber.join(worker).pipe(Effect.catchCause(fatalCause));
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
