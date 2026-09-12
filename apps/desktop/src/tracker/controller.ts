import {
  CapturePreference as CapturePreferenceSchema,
  ScreenObservationAuthorization as TrackerAuthorizationSchema,
} from "@recount/interface/platform";
import type {
  ActivitySummary,
  ActivitySummaryQuery,
  CapturePreference as InterfaceCapturePreference,
  ScreenObservationAuthorization,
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

import { ScreenpipeError } from "../screen-observation/screenpipe/errors.ts";
import { ScreenpipeSession } from "../screen-observation/screenpipe/session.ts";

export type CapturePreference = InterfaceCapturePreference;
export type TrackerAuthorization = ScreenObservationAuthorization;

export interface TrackerStoredState {
  readonly capturePreference: CapturePreference;
  readonly authorization: TrackerAuthorization;
}

export const TrackerStoredStateSchema = Schema.Struct({
  capturePreference: CapturePreferenceSchema,
  authorization: TrackerAuthorizationSchema,
});

export type TrackerStatus = ScreenObservationStatus;

export class TrackerError extends Schema.TaggedError<TrackerError>()(
  "desktop/TrackerError",
  {
    reason: Schema.Literals([
      "authorizationRequired",
      "historyUnavailableWhilePaused",
      "collectorUnavailable",
      "queryCancelled",
    ]),
  }
) {}

interface TrackerControllerOptions<E, StoreError> {
  readonly load: Effect.Effect<TrackerStoredState | undefined, StoreError>;
  readonly save: (state: TrackerStoredState) => Effect.Effect<void, StoreError>;
  readonly makeSession: () => Layer.Layer<ScreenpipeSession, E>;
  readonly now?: () => number;
}

const defaultState: TrackerStoredState = {
  capturePreference: "paused",
  authorization: { state: "signedOut" },
};

export const createTrackerController = <E, StoreError>(
  options: TrackerControllerOptions<E, StoreError>
) =>
  Effect.gen(function* () {
    const owner = yield* Effect.scope;
    const lock = yield* Semaphore.make(1);
    const now = options.now ?? Date.now;
    let state = (yield* options.load) ?? defaultState;
    let collector: TrackerStatus["collector"] = "stopped";
    let active:
      | {
          readonly scope: Scope.Closeable;
          readonly monitor: Fiber.Fiber<void>;
          readonly session: Context.Service.Shape<typeof ScreenpipeSession>;
        }
      | undefined;
    let expiryFiber: Fiber.Fiber<void> | undefined;
    let disposed = false;

    const hasAuthorization = () => {
      if (state.authorization.state === "signedOut") {
        return false;
      }
      return Date.parse(state.authorization.expiresAt) > now();
    };

    const historyAvailability = (): TrackerStatus["historyAvailability"] => {
      if (hasAuthorization()) {
        if (state.capturePreference === "paused") {
          return "unavailableWhilePaused";
        }
        return collector === "running" ? "available" : "collectorFailed";
      }
      return "unauthorized";
    };

    const status = (): TrackerStatus => ({
      capturePreference: state.capturePreference,
      authorization: hasAuthorization() ? "authorized" : "signedOut",
      collector,
      historyAvailability: historyAvailability(),
    });

    const stopCollector = Effect.gen(function* () {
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
        const sessionScope = yield* Scope.make();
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
            Exit.isFailure(exit) ? Scope.close(sessionScope, exit) : Effect.void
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
              }).pipe(Effect.uninterruptible)
            )
          ),
          Effect.catchCause((cause) =>
            Effect.logError("[tracker] failed to clean up Screenpipe.", cause)
          ),
          Effect.interruptible,
          Effect.forkIn(owner)
        );
        active = { scope: sessionScope, monitor, session };
        collector = "running";
      })
    );

    const reconcile = Effect.gen(function* () {
      const eligible =
        state.capturePreference === "enabled" && hasAuthorization();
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
              )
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
              yield* options.save(state);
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

    const getStatus = lock.withPermit(
      Effect.gen(function* () {
        if (!hasAuthorization() && state.authorization.state === "authorized") {
          state = { ...state, authorization: { state: "signedOut" } };
          yield* options.save(state);
          yield* stopCollector;
        }
        return status();
      })
    );

    const setCapturePreference = (preference: CapturePreference) =>
      lock.withPermit(
        Effect.gen(function* () {
          state = { ...state, capturePreference: preference };
          yield* options.save(state);
          yield* reconcile;
          return status();
        })
      );

    const updateAuthorization = (authorization: TrackerAuthorization) =>
      lock.withPermit(
        Effect.gen(function* () {
          state = { ...state, authorization };
          if (!hasAuthorization()) {
            state = { ...state, authorization: { state: "signedOut" } };
          }
          yield* options.save(state);
          yield* reconcile;
          yield* scheduleAuthorizationExpiry;
          return status();
        })
      );

    const retryCollector = lock.withPermit(
      Effect.gen(function* () {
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
            if (!hasAuthorization()) {
              return Effect.fail(
                new TrackerError({ reason: "authorizationRequired" })
              );
            }
            if (state.capturePreference === "paused") {
              return Effect.fail(
                new TrackerError({ reason: "historyUnavailableWhilePaused" })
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
        if (expiryFiber !== undefined) {
          yield* Fiber.interrupt(expiryFiber);
          expiryFiber = undefined;
        }
        yield* lock.withPermit(stopCollector);
      }).pipe(Effect.uninterruptible)
    );
    yield* Effect.addFinalizer(() => shutdown);

    yield* lock.withPermit(
      Effect.gen(function* () {
        if (!hasAuthorization() && state.authorization.state === "authorized") {
          state = { ...state, authorization: { state: "signedOut" } };
          yield* options.save(state);
        }
        yield* reconcile;
        yield* scheduleAuthorizationExpiry;
      })
    );

    return {
      getStatus,
      setCapturePreference,
      updateAuthorization,
      retryCollector,
      getActivitySummary,
      shutdown,
    };
  });

export type TrackerController = Effect.Success<
  ReturnType<typeof createTrackerController>
>;
