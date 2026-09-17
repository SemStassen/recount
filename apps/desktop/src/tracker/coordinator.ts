import type {
  CapturePreference,
  ScreenObservationAuthorization,
  ActivitySummary,
  ActivitySummaryQuery,
  ScreenObservationStatus,
} from "@recount/interface/platform";
import type { Scope } from "effect";
import {
  Cause,
  Context,
  Effect,
  Exit,
  Fiber,
  Layer,
  Schema,
  Semaphore,
} from "effect";

import { Collector } from "./collector.ts";
import { TrackerCredentials } from "./credentials.ts";
import { TrackerPreferenceStore } from "./preference-store.ts";
import type { ScreenpipeSession } from "./screenpipe/session.ts";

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

interface TrackerCoordinatorOptions<E> {
  readonly acquireSession: Effect.Effect<ScreenpipeSession, E, Scope.Scope>;
  readonly now?: () => number;
  readonly initiallyLocked?: boolean;
  readonly recoveryAttempts?: number;
  readonly recoveryDelay?: number;
}

interface TrackerCoordinatorState {
  readonly capturePreference: CapturePreference;
  readonly authorization: ScreenObservationAuthorization;
}

interface TrackerCoordinatorShape {
  readonly getStatus: Effect.Effect<ScreenObservationStatus, unknown>;
  readonly setCapturePreference: (
    preference: CapturePreference
  ) => Effect.Effect<ScreenObservationStatus, unknown>;
  readonly syncSession: (
    authorization: ScreenObservationAuthorization,
    credential?: string
  ) => Effect.Effect<ScreenObservationStatus, unknown>;
  readonly retryCapture: Effect.Effect<ScreenObservationStatus, unknown>;
  readonly getActivitySummary: (
    query?: ActivitySummaryQuery
  ) => Effect.Effect<ActivitySummary, TrackerError>;
  readonly handlePowerEvent: (
    event: "suspend" | "resume" | "lock-screen" | "unlock-screen"
  ) => Effect.Effect<void, unknown>;
  readonly shutdown: Effect.Effect<void>;
}

const makeCoordinator = <E>(options: TrackerCoordinatorOptions<E>) =>
  Effect.gen(function* () {
    const storage = yield* TrackerPreferenceStore;
    const credentials = yield* TrackerCredentials;
    const owner = yield* Effect.scope;
    const lock = yield* Semaphore.make(1);
    const now = options.now ?? Date.now;

    // Preference survives restarts. Authority only comes from backend verification.
    let state: TrackerCoordinatorState = {
      capturePreference: (yield* storage.load)?.capturePreference ?? "paused",
      authorization: { state: "signedOut" },
    };

    let credential = (yield* credentials.load) ?? undefined;
    let credentialVersion = 0;

    // Results are valid only for the credential and wake cycle that requested them.
    let verification:
      | {
          readonly fiber: Fiber.Fiber<void, unknown>;
          readonly credentialVersion: number;
          readonly suspensionVersion: number;
        }
      | undefined;

    let collector: ScreenObservationStatus["collector"] = "stopped";
    let expiryFiber: Fiber.Fiber<void> | undefined;
    let disposed = false;

    const power = {
      sleeping: false,
      locked: options.initiallyLocked ?? false,
      resuming: false,
      suspensionVersion: 0,
    };

    const isSuspended = () => power.sleeping || power.locked || power.resuming;

    let recoveryAttempts = 0;
    let recoveryFiber: Fiber.Fiber<void> | undefined;

    const collectorContext = yield* Layer.build(
      Collector.layer({
        acquireSession: options.acquireSession,
        serialize: (operation) => lock.withPermit(operation),
        onExit: Effect.suspend(() => {
          if (disposed) {
            return Effect.void;
          }

          collector = "failed";

          return scheduleRecovery;
        }),
      })
    );

    const sessions = Context.get(collectorContext, Collector);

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

      collector = "stopped";
      yield* sessions.stop;
    }).pipe(Effect.uninterruptible);

    const startCollector = Effect.gen(function* () {
      collector = "starting";
      yield* sessions.start;
      collector = "running";
    });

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
                Effect.logError("[tracker] failed to start Screenpipe.", cause)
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
      const delay = Math.max(0, Date.parse(authorization.expiresAt) - now());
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

    // Authorization workflows below run under the coordinator lock. Normalize
    // expired results before reconciling; revocation stops recording immediately.
    const applyAuthorization = (value: ScreenObservationAuthorization) =>
      Effect.gen(function* () {
        state = { ...state, authorization: value };

        if (!hasAuthorization()) {
          state = { ...state, authorization: { state: "signedOut" } };
        }

        yield* reconcile;
        yield* scheduleAuthorizationExpiry;
      });

    const signOut = Effect.gen(function* () {
      credential = undefined;
      credentialVersion += 1;
      yield* applyAuthorization({ state: "signedOut" }).pipe(
        Effect.ensuring(credentials.save(null).pipe(Effect.orDie))
      );
    });

    const applyVerification = (
      version: number,
      value: ScreenObservationAuthorization
    ) =>
      Effect.gen(function* () {
        if (disposed || version !== credentialVersion) {
          return;
        }

        yield* value.state === "signedOut" ||
        !(Date.parse(value.expiresAt) > now())
          ? signOut
          : applyAuthorization(value);
      });

    // Shared work belongs to the tracker scope, not to an RPC caller waiting for it.
    const refresh = Effect.gen(function* () {
      const sharedVerification = yield* lock.withPermit(
        Effect.gen(function* () {
          yield* ensureOpen;

          if (credential === undefined) {
            return null;
          }

          if (
            verification !== undefined &&
            verification.credentialVersion === credentialVersion
          ) {
            return verification.fiber;
          }

          const version = credentialVersion;
          const suppliedCredential = credential;
          const { suspensionVersion } = power;

          const fiber = yield* credentials.verify(suppliedCredential).pipe(
            Effect.flatMap((value) =>
              lock.withPermit(applyVerification(version, value))
            ),
            Effect.ensuring(
              lock.withPermit(
                Effect.sync(() => {
                  if (verification?.credentialVersion === version) {
                    verification = undefined;
                  }
                })
              )
            ),
            Effect.forkIn(owner)
          );

          verification = {
            fiber,
            credentialVersion: version,
            suspensionVersion,
          };

          return fiber;
        })
      );

      if (sharedVerification !== null) {
        yield* Fiber.join(sharedVerification);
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

    // Caller-facing workflows. Each mutation checks shutdown under serialization.
    const getStatus = lock.withPermit(
      Effect.gen(function* () {
        // A read also catches expiry if its timer has not run yet.
        if (!hasAuthorization() && state.authorization.state === "authorized") {
          state = { ...state, authorization: { state: "signedOut" } };
          yield* stopCollector;
        }

        return status();
      })
    );

    const setCapturePreference = (preference: CapturePreference) =>
      lock.withPermit(
        Effect.gen(function* () {
          yield* ensureOpen;
          const next = { ...state, capturePreference: preference };

          // Pause takes effect even if saving fails. Enable must be saved first.
          if (preference === "paused") {
            state = next;
            yield* stopCollector;
          }

          yield* storage.save({ capturePreference: preference });
          state = next;
          recoveryAttempts = 0;
          yield* reconcile;

          return status();
        })
      );

    const syncSession = (
      value: ScreenObservationAuthorization,
      suppliedCredential?: string
    ) =>
      Effect.gen(function* () {
        yield* lock.withPermit(
          Effect.gen(function* () {
            yield* ensureOpen;

            if (value.state === "signedOut") {
              yield* signOut;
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

    const retryCapture = lock.withPermit(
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
              return Effect.fail(new TrackerError({ reason: "shuttingDown" }));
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

            if (collector !== "running") {
              return Effect.fail(
                new TrackerError({ reason: "collectorUnavailable" })
              );
            }

            return sessions
              .forkQuery(query)
              .pipe(
                Effect.mapError(
                  () => new TrackerError({ reason: "collectorUnavailable" })
                )
              );
          })
        ),
        (fiber) =>
          Fiber.await(fiber).pipe(
            Effect.flatMap((exit) =>
              Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)
                ? Effect.fail(new TrackerError({ reason: "queryCancelled" }))
                : exit.pipe(
                    Effect.mapError(
                      () => new TrackerError({ reason: "collectorUnavailable" })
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
          yield* Fiber.interrupt(verification.fiber);
        }

        if (expiryFiber !== undefined) {
          yield* Fiber.interrupt(expiryFiber);
          expiryFiber = undefined;
        }

        yield* lock.withPermit(stopCollector);
      }).pipe(Effect.uninterruptible)
    );

    const completeWake = (resumeVersion: number) =>
      lock.withPermit(
        Effect.gen(function* () {
          if (
            disposed ||
            resumeVersion !== power.suspensionVersion ||
            power.sleeping ||
            power.locked
          ) {
            return;
          }

          power.resuming = false;
          yield* reconcile;
        })
      );

    const handlePowerEvent: TrackerCoordinatorShape["handlePowerEvent"] = (
      event
    ) =>
      Effect.gen(function* () {
        const resumeVersion = yield* lock.withPermit(
          Effect.gen(function* () {
            yield* ensureOpen;

            if (event === "suspend") {
              power.sleeping = true;
            }

            if (event === "lock-screen") {
              power.locked = true;
            }

            if (event === "resume") {
              power.sleeping = false;
            }

            if (event === "unlock-screen") {
              power.locked = false;
            }

            if (event === "suspend" || event === "lock-screen") {
              power.suspensionVersion += 1;
              power.resuming = false;
              yield* reconcile;

              return null;
            }

            if (power.sleeping || power.locked) {
              return null;
            }

            power.resuming = true;

            return power.suspensionVersion;
          })
        );

        if (resumeVersion === null) {
          return;
        }

        // A pre-suspension verification may renew authorization, but a new wake
        // needs a fresh attempt. Serialize behind the existing shared request.
        const stale =
          verification !== undefined &&
          verification.suspensionVersion < resumeVersion;

        if (stale) {
          yield* refreshSafely;
        }

        yield* refreshSafely;
        yield* completeWake(resumeVersion);
      });

    yield* Effect.addFinalizer(() => shutdown);
    yield* refreshSafely;

    yield* Effect.sleep("1 minute").pipe(
      Effect.andThen(refreshSafely),
      Effect.forever,
      Effect.forkScoped
    );

    return {
      handlePowerEvent,
      getStatus,
      setCapturePreference,
      syncSession,
      retryCapture,
      getActivitySummary,
      shutdown,
    } satisfies TrackerCoordinatorShape;
  });

/** One serialization point for authority, power state, and capture eligibility. */
export class TrackerCoordinator extends Context.Service<
  TrackerCoordinator,
  TrackerCoordinatorShape
>()("@recount/desktop/TrackerCoordinator") {
  static readonly layer = <E>(options: TrackerCoordinatorOptions<E>) =>
    Layer.effect(TrackerCoordinator, makeCoordinator(options));
}
