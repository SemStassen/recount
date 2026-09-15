import type {
  CapturePreference,
  ScreenObservationAuthorization,
  ActivitySummary,
  ActivitySummaryQuery,
  ScreenObservationStatus,
} from "@recount/interface/platform";
import {
  Cause,
  Context,
  Effect,
  Exit,
  Fiber,
  Layer,
  Schema,
  Scope,
  Semaphore,
} from "effect";

import { TrackerAuthorization } from "./authorization.ts";
import { ScreenpipeError } from "./screenpipe/errors.ts";
import { ScreenpipeSession } from "./screenpipe/session.ts";
import { TrackerStateStore } from "./state-store.ts";
import type { TrackerStoredState } from "./state-store.ts";

export class TrackerError extends Schema.TaggedError<TrackerError>()(
  "desktop/TrackerError",
  {
    reason: Schema.Literals([
      "authorizationRequired",
      "historyUnavailableWhilePaused",
      "collectorUnavailable",
      "queryCancelled",
      "shuttingDown",
    ]),
  }
) {}

interface TrackerCaptureOptions<E> {
  readonly makeSession: () => Layer.Layer<ScreenpipeSession, E>;
  readonly now?: () => number;
  readonly initiallyLocked?: boolean;
  readonly recoveryAttempts?: number;
  readonly recoveryDelay?: number;
}

const defaultState: TrackerStoredState = {
  capturePreference: "paused",
  authorization: { state: "signedOut" },
};

export interface TrackerCaptureShape {
  readonly getStatus: Effect.Effect<ScreenObservationStatus, unknown>;
  readonly setCapturePreference: (
    preference: CapturePreference
  ) => Effect.Effect<ScreenObservationStatus, unknown>;
  readonly updateAuthorization: (
    authorization: ScreenObservationAuthorization,
    credential?: string
  ) => Effect.Effect<ScreenObservationStatus, unknown>;
  readonly retryCollector: Effect.Effect<ScreenObservationStatus, unknown>;
  readonly getActivitySummary: (
    query?: ActivitySummaryQuery
  ) => Effect.Effect<ActivitySummary, TrackerError>;
  readonly handlePowerEvent: (
    event: "suspend" | "resume" | "lock-screen" | "unlock-screen"
  ) => Effect.Effect<void, unknown>;
  readonly shutdown: Effect.Effect<void>;
}

/** Owns capture eligibility, session lifetime, recovery, and access to recorded activity. */
export class TrackerCapture extends Context.Service<
  TrackerCapture,
  TrackerCaptureShape
>()("@recount/desktop/TrackerCapture") {
  static readonly layer = <E>(options: TrackerCaptureOptions<E>) =>
    Layer.effect(
      TrackerCapture,
      Effect.gen(function* () {
        const storage = yield* TrackerStateStore;
        const credentials = yield* TrackerAuthorization;
        const owner = yield* Effect.scope;
        const lock = yield* Semaphore.make(1);
        const now = options.now ?? Date.now;
        let state: TrackerStoredState = {
          ...((yield* storage.load) ?? defaultState),
          authorization: { state: "signedOut" },
        };
        let credential = (yield* credentials.load) ?? undefined;
        let credentialVersion = 0;
        let verification: Fiber.Fiber<void, unknown> | undefined;
        let verificationVersion = -1;
        let verificationSuspension = -1;
        let collector: ScreenObservationStatus["collector"] = "stopped";
        let active:
          | {
              readonly scope: Scope.Closeable;
              readonly monitor: Fiber.Fiber<void>;
              readonly session: Context.Service.Shape<typeof ScreenpipeSession>;
            }
          | undefined;
        let expiryFiber: Fiber.Fiber<void> | undefined;
        let disposed = false;
        let sleeping = false;
        let locked = options.initiallyLocked ?? false;
        let resuming = false;
        let suspensionVersion = 0;
        const isSuspended = () => sleeping || locked || resuming;
        let recoveryAttempts = 0;
        let recoveryFiber: Fiber.Fiber<void> | undefined;
        const ensureOpen = Effect.suspend(() =>
          disposed
            ? Effect.fail(new TrackerError({ reason: "shuttingDown" }))
            : Effect.void
        );

        const hasAuthorization = () => {
          if (state.authorization.state === "signedOut") {
            return false;
          }
          return Date.parse(state.authorization.expiresAt) > now();
        };

        const historyAvailability =
          (): ScreenObservationStatus["historyAvailability"] => {
            if (hasAuthorization()) {
              if (state.capturePreference === "paused") {
                return "unavailableWhilePaused";
              }
              return collector === "running" ? "available" : "collectorFailed";
            }
            return "unauthorized";
          };

        const status = (): ScreenObservationStatus => ({
          capturePreference: state.capturePreference,
          authorization: hasAuthorization() ? "authorized" : "signedOut",
          collector,
          historyAvailability: historyAvailability(),
        });

        const stopCollector = Effect.gen(function* () {
          if (recoveryFiber !== undefined) {
            yield* Fiber.interrupt(recoveryFiber);
            recoveryFiber = undefined;
          }
          const previous = active;
          active = undefined;
          collector = "stopped";
          if (previous !== undefined) {
            yield* Fiber.interrupt(previous.monitor);
            yield* Scope.close(previous.scope, Exit.void);
          }
        }).pipe(Effect.uninterruptible);

        const startCollector = Effect.uninterruptibleMask((restore) =>
          Effect.gen(function* () {
            collector = "starting";
            const sessionScope = yield* Scope.fork(owner);
            const built = yield* restore(
              Effect.suspend(() =>
                Layer.buildWithScope(options.makeSession(), sessionScope)
              )
            ).pipe(
              Effect.mapError((cause) =>
                cause instanceof ScreenpipeError
                  ? cause
                  : new ScreenpipeError({ cause })
              ),
              Effect.onExit((exit) =>
                Exit.isFailure(exit)
                  ? Scope.close(sessionScope, exit)
                  : Effect.void
              )
            );
            const session = Context.get(built, ScreenpipeSession);
            const monitor = yield* session.waitForExit.pipe(
              Effect.exit,
              Effect.flatMap((exit) =>
                lock.withPermit(
                  Effect.gen(function* () {
                    if (active?.scope !== sessionScope || disposed) {
                      return;
                    }
                    active = undefined;
                    collector = "failed";
                    yield* Effect.logError(
                      "[tracker] Screenpipe exited unexpectedly.",
                      exit
                    );
                    yield* Scope.close(sessionScope, exit);
                    yield* scheduleRecovery;
                  }).pipe(Effect.uninterruptible)
                )
              ),
              Effect.catchCause((cause) =>
                Effect.logError(
                  "[tracker] failed to clean up Screenpipe.",
                  cause
                )
              ),
              Effect.interruptible,
              Effect.forkIn(owner)
            );
            active = { scope: sessionScope, monitor, session };
            collector = "running";
          })
        );

        const scheduleRecovery: Effect.Effect<void> = Effect.suspend(() => {
          if (
            disposed ||
            isSuspended() ||
            recoveryAttempts >= (options.recoveryAttempts ?? 3)
          ) {
            return Effect.void;
          }
          recoveryAttempts += 1;
          return Effect.sleep(
            (options.recoveryDelay ?? 1000) * recoveryAttempts
          ).pipe(
            Effect.andThen(
              lock.withPermit(
                Effect.gen(function* () {
                  recoveryFiber = undefined;
                  if (
                    disposed ||
                    isSuspended() ||
                    !hasAuthorization() ||
                    state.capturePreference !== "enabled" ||
                    collector !== "failed"
                  ) {
                    return;
                  }
                  collector = "stopped";
                  yield* reconcile;
                })
              )
            ),
            Effect.forkIn(owner),
            Effect.tap((fiber) =>
              Effect.sync(() => {
                recoveryFiber = fiber;
              })
            ),
            Effect.asVoid
          );
        });

        const reconcile = Effect.gen(function* () {
          const eligible =
            !disposed &&
            !isSuspended() &&
            state.capturePreference === "enabled" &&
            hasAuthorization();
          if (!eligible) {
            yield* stopCollector;
          } else if (collector === "stopped") {
            yield* startCollector.pipe(
              Effect.catchCause((cause) =>
                Effect.sync(() => {
                  collector = "failed";
                }).pipe(
                  Effect.andThen(
                    Effect.logError(
                      "[tracker] failed to start Screenpipe.",
                      cause
                    )
                  ),
                  Effect.andThen(scheduleRecovery)
                )
              )
            );
          }
        });

        const scheduleAuthorizationExpiry = Effect.gen(function* () {
          if (expiryFiber !== undefined) {
            yield* Fiber.interrupt(expiryFiber);
            expiryFiber = undefined;
          }
          if (state.authorization.state === "signedOut") {
            return;
          }
          const { authorization } = state;
          const delay = Math.max(
            0,
            Date.parse(authorization.expiresAt) - now()
          );
          expiryFiber = yield* Effect.sleep(delay).pipe(
            Effect.andThen(
              lock.withPermit(
                Effect.gen(function* () {
                  if (
                    disposed ||
                    state.authorization.state === "signedOut" ||
                    state.authorization.userId !== authorization.userId ||
                    state.authorization.expiresAt !== authorization.expiresAt ||
                    hasAuthorization()
                  ) {
                    return;
                  }
                  state = { ...state, authorization: { state: "signedOut" } };

                  yield* stopCollector;
                  yield* storage.save(state);
                })
              )
            ),
            Effect.catchCause((cause) =>
              Cause.hasInterruptsOnly(cause)
                ? Effect.void
                : Effect.logError(
                    "[tracker] failed to apply authorization expiry.",
                    cause
                  )
            ),
            Effect.forkIn(owner)
          );
        });

        const getStatus = lock.withPermit(
          Effect.gen(function* () {
            if (
              !hasAuthorization() &&
              state.authorization.state === "authorized"
            ) {
              state = { ...state, authorization: { state: "signedOut" } };

              yield* stopCollector;
              yield* storage.save(state);
            }
            return status();
          })
        );

        const setCapturePreference = (
          preference: typeof CapturePreference.Type
        ) =>
          lock.withPermit(
            Effect.gen(function* () {
              yield* ensureOpen;
              const next = { ...state, capturePreference: preference };
              if (preference === "paused") {
                state = next;
                yield* stopCollector;
              }
              yield* storage.save(next);
              state = next;
              recoveryAttempts = 0;
              yield* reconcile;
              return status();
            })
          );

        // Called only while holding the capture lock.
        const applyAuthorization = (value: ScreenObservationAuthorization) =>
          Effect.gen(function* () {
            state = { ...state, authorization: value };
            if (!hasAuthorization()) {
              state = { ...state, authorization: { state: "signedOut" } };
              yield* stopCollector;
            }
            yield* storage.save(state);
            yield* reconcile;
            yield* scheduleAuthorizationExpiry;
          });

        // Shared work belongs to capture's scope, not to an RPC caller waiting for it.
        const refresh = Effect.gen(function* () {
          const fiber = yield* lock.withPermit(
            Effect.gen(function* () {
              yield* ensureOpen;
              if (credential === undefined) {
                return null;
              }
              if (
                verification !== undefined &&
                verificationVersion === credentialVersion
              ) {
                return verification;
              }
              const version = credentialVersion;
              const suppliedCredential = credential;
              verificationVersion = version;
              verificationSuspension = suspensionVersion;
              verification = yield* credentials.verify(suppliedCredential).pipe(
                Effect.flatMap((value) =>
                  lock.withPermit(
                    Effect.gen(function* () {
                      if (disposed || version !== credentialVersion) {
                        return;
                      }
                      if (
                        value.state === "signedOut" ||
                        !(Date.parse(value.expiresAt) > now())
                      ) {
                        credential = undefined;
                        credentialVersion += 1;
                        yield* applyAuthorization({
                          state: "signedOut",
                        }).pipe(
                          Effect.ensuring(
                            credentials.save(null).pipe(Effect.orDie)
                          )
                        );
                      } else {
                        yield* applyAuthorization(value);
                      }
                    })
                  )
                ),
                Effect.ensuring(
                  lock.withPermit(
                    Effect.sync(() => {
                      if (verificationVersion === version) {
                        verification = undefined;
                      }
                    })
                  )
                ),
                Effect.forkIn(owner)
              );
              return verification;
            })
          );
          if (fiber !== null) {
            yield* Fiber.join(fiber);
          }
        });
        const refreshSafely = refresh.pipe(
          Effect.catchCause((cause) =>
            Cause.hasInterruptsOnly(cause)
              ? Effect.void
              : Effect.logWarning(
                  "[tracker] session verification unavailable; retaining existing eligibility until expiry."
                )
          )
        );

        const updateAuthorization = (
          value: ScreenObservationAuthorization,
          suppliedCredential?: string
        ) =>
          Effect.gen(function* () {
            yield* lock.withPermit(
              Effect.gen(function* () {
                yield* ensureOpen;
                if (value.state === "signedOut") {
                  credential = undefined;
                  credentialVersion += 1;
                  yield* applyAuthorization({ state: "signedOut" }).pipe(
                    Effect.ensuring(credentials.save(null).pipe(Effect.orDie))
                  );
                } else {
                  if (
                    suppliedCredential === undefined ||
                    suppliedCredential === ""
                  ) {
                    yield* Effect.fail(
                      new Error("A session credential is required")
                    );
                    return;
                  }
                  if (credential !== suppliedCredential) {
                    credentialVersion += 1;
                    credential = undefined;
                    yield* applyAuthorization({ state: "signedOut" });
                    yield* credentials.save(suppliedCredential);
                    credential = suppliedCredential;
                  }
                }
              })
            );
            if (value.state === "authorized") {
              yield* refresh;
            }
            return yield* getStatus;
          });

        const retryCollector = lock.withPermit(
          Effect.gen(function* () {
            yield* ensureOpen;
            recoveryAttempts = 0;
            if (
              state.capturePreference === "enabled" &&
              hasAuthorization() &&
              collector === "failed"
            ) {
              collector = "stopped";
              yield* reconcile;
            }
            return status();
          })
        );

        const getActivitySummary = (
          query?: ActivitySummaryQuery
        ): Effect.Effect<ActivitySummary, TrackerError> =>
          Effect.acquireUseRelease(
            lock.withPermit(
              Effect.suspend(() => {
                if (disposed) {
                  return Effect.fail(
                    new TrackerError({ reason: "shuttingDown" })
                  );
                }
                if (!hasAuthorization()) {
                  return Effect.fail(
                    new TrackerError({ reason: "authorizationRequired" })
                  );
                }
                if (state.capturePreference === "paused") {
                  return Effect.fail(
                    new TrackerError({
                      reason: "historyUnavailableWhilePaused",
                    })
                  );
                }
                if (active === undefined) {
                  return Effect.fail(
                    new TrackerError({ reason: "collectorUnavailable" })
                  );
                }
                return active.session
                  .getActivitySummary(query)
                  .pipe(Effect.forkIn(active.scope));
              })
            ),
            (fiber) =>
              Fiber.await(fiber).pipe(
                Effect.flatMap((exit) =>
                  Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)
                    ? Effect.fail(
                        new TrackerError({ reason: "queryCancelled" })
                      )
                    : exit.pipe(
                        Effect.mapError(
                          () =>
                            new TrackerError({ reason: "collectorUnavailable" })
                        )
                      )
                )
              ),
            Fiber.interrupt
          );

        const shutdown = yield* Effect.cached(
          Effect.gen(function* () {
            disposed = true;
            credentialVersion += 1;
            if (verification !== undefined) {
              yield* Fiber.interrupt(verification);
            }
            if (expiryFiber !== undefined) {
              yield* Fiber.interrupt(expiryFiber);
              expiryFiber = undefined;
            }
            yield* lock.withPermit(stopCollector);
          }).pipe(Effect.uninterruptible)
        );
        const handlePowerEvent: TrackerCaptureShape["handlePowerEvent"] = (
          event
        ) =>
          Effect.gen(function* () {
            const resumeVersion = yield* lock.withPermit(
              Effect.gen(function* () {
                yield* ensureOpen;
                if (event === "suspend") {
                  sleeping = true;
                }
                if (event === "lock-screen") {
                  locked = true;
                }
                if (event === "resume") {
                  sleeping = false;
                }
                if (event === "unlock-screen") {
                  locked = false;
                }
                if (event === "suspend" || event === "lock-screen") {
                  suspensionVersion += 1;
                  resuming = false;
                  yield* reconcile;
                  return null;
                }
                if (sleeping || locked) {
                  return null;
                }
                resuming = true;
                return suspensionVersion;
              })
            );
            if (resumeVersion === null) {
              return;
            }
            // A pre-suspension verification may renew authorization, but a new wake
            // needs a fresh attempt. Serialize behind the existing shared request.
            const stale =
              verification !== undefined &&
              verificationSuspension < resumeVersion;
            if (stale) {
              yield* refreshSafely;
            }
            yield* refreshSafely;
            yield* lock.withPermit(
              Effect.gen(function* () {
                if (
                  disposed ||
                  resumeVersion !== suspensionVersion ||
                  sleeping ||
                  locked
                ) {
                  return;
                }
                resuming = false;
                yield* reconcile;
              })
            );
          });

        yield* Effect.addFinalizer(() => shutdown);
        yield* refreshSafely;
        yield* Effect.sleep("1 minute").pipe(
          Effect.andThen(refreshSafely),
          Effect.forever,
          Effect.forkScoped
        );

        return TrackerCapture.of({
          handlePowerEvent,
          getStatus,
          setCapturePreference,
          updateAuthorization,
          retryCollector,
          getActivitySummary,
          shutdown,
        });
      })
    );
}
