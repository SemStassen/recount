import { CaptureStatus } from "@recount/app-ui/host";
import type {
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
  RecordedActivityStatus,
} from "@recount/app-ui/host";
import type { Scope, Stream } from "effect";
import {
  Cause,
  Context,
  Effect,
  Equal,
  Exit,
  Fiber,
  Layer,
  Latch,
  Match,
  Option,
  Result,
  Semaphore,
  SubscriptionRef,
} from "effect";

import { RecorderError } from "./errors.ts";
import { RecorderPreferenceStore } from "./preference-store.ts";
import { RecordingEngine } from "./recording-engine.ts";
import type {
  CaptureAccessMode,
  RecordedActivityEvidence,
  RecordedActivityEvidenceError,
  RecordedActivityEvidenceQuery,
  RecordingEngineSession,
  RecordingEngineSessionError,
  RecordingEngineFailure,
} from "./recording-engine.ts";

interface RecorderOptions {
  readonly recoveryAttempts?: number;
  readonly recoveryDelay?: number;
}

interface CaptureIntentAndEligibilityState {
  isCaptureEnabled: boolean;
  isShuttingDown: boolean;
  isSuspended: boolean;
  isScreenLocked: boolean;
  revision: number;
}

/** A failed capture keeps why it failed; no other phase carries a reason. */
type CaptureState =
  | { readonly phase: "stopped" | "starting" | "ready" }
  | {
      readonly phase: "failed";
      readonly reason: RecordingEngineFailure["reason"];
    };

interface CaptureLifetimeState {
  state: CaptureState;
  recoveryAttempts: number;
  pendingAccessMode: CaptureAccessMode;
  attemptFiber: Fiber.Fiber<never, RecordingEngineFailure> | undefined;
  readonly changeRequested: Latch.Latch;
}

type RecordingEngineSessionState =
  | { readonly phase: "stopped" | "starting" | "failed" }
  | {
      readonly phase: "running";
      readonly scope: Scope.Scope;
      readonly session: RecordingEngineSession;
    };

interface RecordingEngineLifetimeState {
  sessionState: RecordingEngineSessionState;
  workerFiber: Fiber.Fiber<void, RecordingEngineFailure> | undefined;
  readonly retryRequested: Latch.Latch;
}

interface AcceptedCaptureIntent {
  readonly isCaptureEnabled: boolean;
  readonly revision: number;
  readonly waitForRetiredCapture: Effect.Effect<void>;
}

interface RecorderShape {
  readonly run: Effect.Effect<void>;
  readonly getRecordedActivityEvidence: (
    query: RecordedActivityEvidenceQuery
  ) => Effect.Effect<
    RecordedActivityEvidence,
    RecorderError | RecordedActivityEvidenceError
  >;
  readonly getCaptureStatus: Effect.Effect<RecordedActivityStatus>;
  /** The current status, then every status that differs from the one before. It never ends, so consumers interrupt it. */
  readonly captureStatusChanges: Stream.Stream<RecordedActivityStatus>;
  readonly setCaptureEnabled: (
    isEnabled: boolean
  ) => Effect.Effect<RecordedActivityStatus>;
  readonly retryCapture: Effect.Effect<RecordedActivityStatus>;
  readonly getRecordedActivitySummary: (
    query: RecordedActivitySummaryQuery
  ) => Effect.Effect<RecordedActivitySummary>;
  readonly handlePowerEvent: (
    event: "suspend" | "resume" | "lock-screen" | "unlock-screen"
  ) => Effect.Effect<void>;
}

// Preserve every reason: Effect.orDie recovers a typed failure from a mixed
// Cause, which can discard a sibling cleanup defect in the pinned Effect version.
const failWithFatalCause = <E>(cause: Cause.Cause<E>) =>
  Effect.failCause(
    Cause.fromReasons<never>(
      cause.reasons.map((reason) =>
        Cause.isFailReason(reason) ? Cause.makeDieReason(reason.error) : reason
      )
    )
  );

// Interrupting a fiber waits, but discards its Exit. Inspect it explicitly so
// cleanup defects cannot be mistaken for a successful stop.
const interruptAndJoinWorker = Effect.fnUntraced(function* <A, E>(
  worker: Fiber.Fiber<A, E>
) {
  yield* Fiber.interrupt(worker);
  const exit = yield* Fiber.await(worker);

  if (Exit.isFailure(exit) && Exit.hasDies(exit)) {
    return yield* failWithFatalCause(exit.cause);
  }

  return yield* Effect.void;
});

/** One serialization point for capture enablement, power state, and recording engine lifetime. */
export class Recorder extends Context.Service<Recorder, RecorderShape>()(
  "@recount/desktop/Recorder"
) {
  static readonly layer = (options: RecorderOptions = {}) =>
    Layer.effect(
      Recorder,
      Effect.gen(function* () {
        const recorderPreferenceStore = yield* RecorderPreferenceStore;
        const recordingEngine = yield* RecordingEngine;
        const recorderScope = yield* Effect.scope;
        const stateTransitionLock = yield* Semaphore.make(1);
        const captureIntentPersistenceLock = yield* Semaphore.make(1);
        let hasRecorderRunStarted = false;

        // Capture belongs to this OS user and is independent of UI authentication.
        const captureIntent: CaptureIntentAndEligibilityState = {
          isCaptureEnabled: (yield* recorderPreferenceStore.load)
            .isCaptureEnabled,
          isShuttingDown: false,
          isSuspended: false,
          isScreenLocked: false,
          revision: 0,
        };

        const captureLifetime: CaptureLifetimeState = {
          state: { phase: "stopped" },
          recoveryAttempts: 0,
          pendingAccessMode: "check",
          attemptFiber: undefined,
          changeRequested: yield* Latch.make(),
        };

        const recordingEngineLifetime: RecordingEngineLifetimeState = {
          sessionState: { phase: "stopped" },
          workerFiber: undefined,
          retryRequested: yield* Latch.make(),
        };

        const ensureRecorderIsOpen = Effect.suspend(() =>
          captureIntent.isShuttingDown
            ? Effect.fail(new RecorderError({ reason: "shuttingDown" }))
            : Effect.void
        );

        const getHistoryAvailability =
          (): RecordedActivityStatus["historyAvailability"] =>
            recordingEngineLifetime.sessionState.phase === "running"
              ? "available"
              : "recordingEngineUnavailable";

        /** Engine failure reasons stay here; the status names only what the user can act on. */
        const getCaptureSnapshot = (): CaptureStatus => {
          const { state } = captureLifetime;

          return Match.value(state).pipe(
            Match.when({ phase: "stopped" }, () =>
              CaptureStatus.cases.Stopped.make({})
            ),
            Match.when({ phase: "starting" }, () =>
              CaptureStatus.cases.Starting.make({})
            ),
            Match.when({ phase: "ready" }, () =>
              CaptureStatus.cases.Ready.make({})
            ),
            Match.when({ phase: "failed" }, ({ reason }) =>
              CaptureStatus.cases.Failed.make({
                reason:
                  reason === "permissionDenied"
                    ? "permissionRequired"
                    : "unavailable",
              })
            ),
            Match.exhaustive
          );
        };

        const getStatusSnapshot = (): RecordedActivityStatus => ({
          isCaptureEnabled: captureIntent.isCaptureEnabled,
          capture: getCaptureSnapshot(),
          historyAvailability: getHistoryAvailability(),
        });

        const captureStatus = yield* SubscriptionRef.make(getStatusSnapshot());

        // Every state change happens inside a transition, so publishing when one
        // ends keeps captureStatus current without each mutation remembering to.
        const withStateTransition = <A, E, R>(
          transition: Effect.Effect<A, E, R>
        ) =>
          stateTransitionLock.withPermit(
            transition.pipe(
              Effect.ensuring(
                SubscriptionRef.updateSome(captureStatus, (current) => {
                  const next = getStatusSnapshot();

                  return Equal.equals(current, next)
                    ? Option.none()
                    : Option.some(next);
                })
              )
            )
          );

        const isCaptureEligible = () =>
          !captureIntent.isShuttingDown &&
          !captureIntent.isSuspended &&
          !captureIntent.isScreenLocked &&
          captureIntent.isCaptureEnabled;

        // State transitions run in withStateTransition. Retired work is joined
        // outside the lock so status, intent, and power events remain responsive.
        const retireCapture = Effect.gen(function* () {
          captureLifetime.state = { phase: "stopped" };
          captureLifetime.pendingAccessMode = "check";
          captureLifetime.recoveryAttempts = 0;
          yield* captureLifetime.changeRequested.open;
          const captureWorkerFiber = captureLifetime.attemptFiber;

          return {
            waitForCleanup: captureWorkerFiber
              ? interruptAndJoinWorker(captureWorkerFiber)
              : Effect.void,
          };
        });

        const requestEligibleCapture = Effect.fnUntraced(function* (
          accessMode: CaptureAccessMode = "check"
        ) {
          if (
            isCaptureEligible() &&
            captureLifetime.state.phase === "stopped"
          ) {
            if (accessMode === "request") {
              captureLifetime.pendingAccessMode = "request";
            }

            captureLifetime.state = { phase: "starting" };
            yield* captureLifetime.changeRequested.open;
          }
        });

        const beginCaptureAttempt = Effect.gen(function* () {
          yield* captureLifetime.changeRequested.close;

          if (
            !isCaptureEligible() ||
            captureLifetime.state.phase === "failed"
          ) {
            return null;
          }

          const accessMode = captureLifetime.pendingAccessMode;
          captureLifetime.pendingAccessMode = "check";
          captureLifetime.state = { phase: "starting" };

          return accessMode;
        });

        const publishCaptureReadiness = Effect.sync(() => {
          if (
            isCaptureEligible() &&
            captureLifetime.state.phase === "starting"
          ) {
            captureLifetime.state = { phase: "ready" };
          }
        });

        const clearCaptureFailure = Effect.sync(() => {
          if (captureLifetime.state.phase === "failed") {
            captureLifetime.state = { phase: "stopped" };
          }
        });

        const recordCaptureFailure = Effect.fnUntraced(function* (
          failure: RecordingEngineFailure
        ) {
          if (
            !isCaptureEligible() ||
            captureLifetime.changeRequested.isOpen()
          ) {
            return false;
          }

          captureLifetime.state = { phase: "failed", reason: failure.reason };

          if (
            !failure.retryable ||
            captureLifetime.recoveryAttempts >= (options.recoveryAttempts ?? 3)
          ) {
            return false;
          }

          captureLifetime.recoveryAttempts += 1;
          yield* captureLifetime.changeRequested.close;

          return true;
        });

        const prepareCaptureRecovery = Effect.sync(() => {
          if (isCaptureEligible()) {
            captureLifetime.state = { phase: "stopped" };
          }
        });

        const runCaptureLifetime = Effect.fnUntraced(
          function* (recordingEngineSession: RecordingEngineSession) {
            const captureWorkerFiber = yield* withStateTransition(
              Effect.gen(function* () {
                const captureAccessMode = yield* beginCaptureAttempt;

                if (captureAccessMode === null) {
                  return null;
                }

                const captureAttemptFiber = yield* Effect.gen(function* () {
                  const captureSession =
                    yield* recordingEngineSession.acquireCapture(
                      captureAccessMode
                    );

                  yield* withStateTransition(publishCaptureReadiness);

                  return yield* captureSession.waitForFailure;
                }).pipe(
                  Effect.scoped,
                  Effect.interruptible,
                  Effect.forkChild({ startImmediately: true })
                );

                captureLifetime.attemptFiber = captureAttemptFiber;

                return captureAttemptFiber;
              })
            );

            if (!captureWorkerFiber) {
              yield* captureLifetime.changeRequested.await;

              return yield* Effect.void;
            }

            // Only the observation is raced. This owner always joins the actual
            // scoped attempt, including release, before it can start another one.
            const captureChangeRequested = yield* Fiber.await(
              captureWorkerFiber
            ).pipe(
              Effect.as(false),
              Effect.raceFirst(
                captureLifetime.changeRequested.await.pipe(Effect.as(true))
              ),
              Effect.ensuring(interruptAndJoinWorker(captureWorkerFiber)),
              Effect.ensuring(
                withStateTransition(
                  Effect.sync(() => {
                    captureLifetime.attemptFiber = undefined;
                  })
                )
              )
            );

            const captureExit = yield* Fiber.await(captureWorkerFiber);

            if (
              Exit.isFailure(captureExit) &&
              Cause.hasDies(captureExit.cause)
            ) {
              return yield* Effect.failCause(captureExit.cause);
            }

            if (
              captureChangeRequested ||
              Exit.isSuccess(captureExit) ||
              Cause.hasInterrupts(captureExit.cause)
            ) {
              return yield* Effect.void;
            }

            const captureFailureResult = Cause.findError(captureExit.cause);

            if (Result.isFailure(captureFailureResult)) {
              return yield* Effect.failCause(captureFailureResult.failure);
            }

            const captureFailure = captureFailureResult.success;
            yield* Effect.logError("[recorder] capture failed.", {
              reason: captureFailure.reason,
              exitCode: captureFailure.exitCode,
            });

            const shouldRecoverCapture = yield* withStateTransition(
              recordCaptureFailure(captureFailure)
            );

            if (shouldRecoverCapture) {
              yield* captureLifetime.changeRequested.await.pipe(
                Effect.timeoutOrElse({
                  duration:
                    (options.recoveryDelay ?? 1000) *
                    captureLifetime.recoveryAttempts,
                  orElse: () => Effect.void,
                })
              );
              yield* withStateTransition(prepareCaptureRecovery);
            }

            return yield* Effect.void;
          },
          (effect) => Effect.forever(effect)
        );

        // Each attempt owns acquisition, queries, and cleanup. Recovery cannot open
        // another recording engine until the preceding scoped attempt has completely closed.
        const runRecordingEngineLifetime = Effect.gen(function* () {
          let recordingEngineRecoveryAttempts = 0;

          const beginRecordingEngineAttempt = withStateTransition(
            Effect.gen(function* () {
              if (captureIntent.isShuttingDown) {
                return false;
              }

              if (recordingEngineLifetime.retryRequested.isOpen()) {
                recordingEngineRecoveryAttempts = 0;
              }

              yield* recordingEngineLifetime.retryRequested.close;
              recordingEngineLifetime.sessionState = { phase: "starting" };

              return true;
            })
          );

          const attempt = Effect.gen(function* () {
            const scope = yield* Effect.scope;
            const session = yield* recordingEngine.open;
            yield* withStateTransition(
              Effect.gen(function* () {
                if (captureIntent.isShuttingDown) {
                  return;
                }

                recordingEngineLifetime.sessionState = {
                  phase: "running",
                  scope,
                  session,
                };

                yield* clearCaptureFailure;
                yield* requestEligibleCapture();
              })
            );

            return yield* Effect.acquireUseRelease(
              runCaptureLifetime(session).pipe(
                Effect.interruptible,
                Effect.forkChild
              ),
              (worker) =>
                session.waitForFailure.pipe(
                  Effect.raceFirst(Fiber.join(worker))
                ),
              interruptAndJoinWorker
            );
          }).pipe(
            Effect.onExit(() =>
              Effect.gen(function* () {
                const retiredCapture = yield* withStateTransition(
                  Effect.gen(function* () {
                    recordingEngineLifetime.sessionState = {
                      phase: captureIntent.isShuttingDown
                        ? "stopped"
                        : "failed",
                    };
                    const result = yield* retireCapture;

                    if (
                      captureIntent.isCaptureEnabled &&
                      !captureIntent.isShuttingDown
                    ) {
                      captureLifetime.state = {
                        phase: "failed",
                        reason: "unavailable",
                      };
                    }

                    return result;
                  })
                );

                yield* retiredCapture.waitForCleanup;
              })
            ),
            Effect.scoped,
            Effect.exit
          );

          while (!captureIntent.isShuttingDown) {
            if (!(yield* beginRecordingEngineAttempt)) {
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

            if (
              error.retryable &&
              recordingEngineRecoveryAttempts < (options.recoveryAttempts ?? 3)
            ) {
              recordingEngineRecoveryAttempts += 1;
              yield* recordingEngineLifetime.retryRequested.await.pipe(
                Effect.timeoutOrElse({
                  duration:
                    (options.recoveryDelay ?? 1000) *
                    recordingEngineRecoveryAttempts,
                  orElse: () => Effect.void,
                })
              );
            } else {
              yield* recordingEngineLifetime.retryRequested.await;
            }
          }

          return yield* Effect.void;
        });

        const getCaptureStatus = SubscriptionRef.get(captureStatus);

        const acceptCaptureIntent = (isEnabled: boolean) =>
          withStateTransition(
            Effect.gen(function* () {
              // Disable inhibits capture even while an older preference write is pending.
              yield* ensureRecorderIsOpen;
              captureIntent.revision += 1;
              const { revision } = captureIntent;

              if (!isEnabled) {
                captureIntent.isCaptureEnabled = false;
              }

              const waitForRetiredCapture = isEnabled
                ? Effect.void
                : (yield* retireCapture).waitForCleanup;

              return {
                isCaptureEnabled: isEnabled,
                revision,
                waitForRetiredCapture,
              } satisfies AcceptedCaptureIntent;
            })
          );

        const persistAndApplyCaptureIntent = (
          acceptedIntent: AcceptedCaptureIntent
        ) =>
          captureIntentPersistenceLock.withPermit(
            Effect.gen(function* () {
              if (acceptedIntent.revision !== captureIntent.revision) {
                return;
              }

              yield* recorderPreferenceStore.save({
                isCaptureEnabled: acceptedIntent.isCaptureEnabled,
              });
              yield* withStateTransition(
                Effect.gen(function* () {
                  if (
                    acceptedIntent.revision !== captureIntent.revision ||
                    captureIntent.isShuttingDown
                  ) {
                    return;
                  }

                  captureIntent.isCaptureEnabled =
                    acceptedIntent.isCaptureEnabled;
                  captureLifetime.recoveryAttempts = 0;
                  yield* clearCaptureFailure;
                  yield* requestEligibleCapture("request");
                })
              );
            })
          );

        // Queries run in the session scope so closing the session cancels them;
        // engine failures surface as unavailability, other typed errors pass through.
        const queryRecordingEngineHistory = <A, QueryError>(
          query: (
            session: RecordingEngineSession
          ) => Effect.Effect<A, RecordingEngineSessionError | QueryError>
        ) =>
          Effect.acquireUseRelease(
            withStateTransition(
              Effect.suspend(() => {
                if (captureIntent.isShuttingDown) {
                  return Effect.fail(
                    new RecorderError({ reason: "shuttingDown" })
                  );
                }

                if (recordingEngineLifetime.sessionState.phase !== "running") {
                  return Effect.fail(
                    new RecorderError({ reason: "recordingEngineUnavailable" })
                  );
                }

                return query(recordingEngineLifetime.sessionState.session).pipe(
                  Effect.catchTag("desktop/RecordingEngineSessionError", () =>
                    Effect.fail(
                      new RecorderError({
                        reason: "recordingEngineUnavailable",
                      })
                    )
                  ),
                  Effect.forkIn(recordingEngineLifetime.sessionState.scope)
                );
              })
            ),
            (fiber) =>
              Fiber.await(fiber).pipe(
                Effect.flatMap((exit) =>
                  Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)
                    ? Effect.fail(
                        new RecorderError({ reason: "queryCancelled" })
                      )
                    : exit
                )
              ),
            Fiber.interrupt
          );

        // Closing the Recorder's scope is the only way to shut it down.
        yield* Effect.addFinalizer(() =>
          Effect.gen(function* () {
            captureIntent.isShuttingDown = true;

            const retiredCapture = yield* withStateTransition(
              Effect.gen(function* () {
                recordingEngineLifetime.sessionState = { phase: "stopped" };

                return yield* retireCapture;
              })
            );

            yield* retiredCapture.waitForCleanup.pipe(
              Effect.ensuring(
                Effect.gen(function* () {
                  if (!recordingEngineLifetime.workerFiber) {
                    return yield* Effect.void;
                  }

                  yield* Fiber.interrupt(recordingEngineLifetime.workerFiber);

                  const exit = yield* Fiber.await(
                    recordingEngineLifetime.workerFiber
                  );

                  if (
                    Exit.isFailure(exit) &&
                    !Cause.hasInterruptsOnly(exit.cause)
                  ) {
                    return yield* failWithFatalCause(exit.cause);
                  }

                  return yield* Effect.void;
                })
              )
            );
          })
        );

        return Recorder.of({
          // Only evidence reads have a caller that recovers. All other failures are defects.
          run: Effect.gen(function* () {
            const recordingEngineWorkerFiber = yield* withStateTransition(
              Effect.gen(function* () {
                if (hasRecorderRunStarted) {
                  return yield* Effect.die(
                    new Error("Recorder.run already has an owner.")
                  );
                }

                hasRecorderRunStarted = true;

                recordingEngineLifetime.workerFiber =
                  yield* runRecordingEngineLifetime.pipe(
                    Effect.interruptible,
                    Effect.forkIn(recorderScope)
                  );

                return recordingEngineLifetime.workerFiber;
              })
            );

            return yield* Fiber.join(recordingEngineWorkerFiber).pipe(
              Effect.catchCause(failWithFatalCause)
            );
          }),
          handlePowerEvent: Effect.fn("Recorder.handlePowerEvent")(
            function* (event) {
              let waitForCaptureCleanup = Effect.void;
              yield* withStateTransition(
                Effect.gen(function* () {
                  yield* ensureRecorderIsOpen;

                  if (event === "suspend") {
                    captureIntent.isSuspended = true;
                  }

                  if (event === "resume") {
                    captureIntent.isSuspended = false;
                  }

                  if (event === "lock-screen") {
                    captureIntent.isScreenLocked = true;
                  }

                  if (event === "unlock-screen") {
                    captureIntent.isScreenLocked = false;
                  }

                  if (isCaptureEligible()) {
                    yield* requestEligibleCapture();
                  } else {
                    waitForCaptureCleanup = (yield* retireCapture)
                      .waitForCleanup;
                  }
                })
              );
              yield* waitForCaptureCleanup;
            },
            Effect.uninterruptible,
            Effect.catchCause(failWithFatalCause)
          ),
          getCaptureStatus,
          captureStatusChanges: SubscriptionRef.changes(captureStatus),
          setCaptureEnabled: Effect.fn("Recorder.setCaptureEnabled")(
            function* (isEnabled) {
              const acceptedIntent = yield* acceptCaptureIntent(isEnabled);
              yield* persistAndApplyCaptureIntent(acceptedIntent).pipe(
                Effect.ensuring(acceptedIntent.waitForRetiredCapture)
              );

              return yield* getCaptureStatus;
            },
            Effect.uninterruptible,
            Effect.catchCause(failWithFatalCause)
          ),
          retryCapture: withStateTransition(
            Effect.gen(function* () {
              yield* ensureRecorderIsOpen;
              captureLifetime.recoveryAttempts = 0;

              if (recordingEngineLifetime.sessionState.phase === "failed") {
                yield* recordingEngineLifetime.retryRequested.open;
              }

              yield* clearCaptureFailure;
              yield* requestEligibleCapture("request");

              return getStatusSnapshot();
            })
          ).pipe(Effect.uninterruptible, Effect.catchCause(failWithFatalCause)),
          getRecordedActivitySummary: (query) =>
            queryRecordingEngineHistory((session) =>
              session.getRecordedActivitySummary(query)
            ).pipe(Effect.catchCause(failWithFatalCause)),
          getRecordedActivityEvidence: (query) =>
            queryRecordingEngineHistory((session) =>
              session.getRecordedActivityEvidence(query)
            ),
        });
      })
    );
}
