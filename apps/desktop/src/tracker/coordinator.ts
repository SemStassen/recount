import type {
  CapturePreference,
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
import { TrackerPreferenceStore } from "./preference-store.ts";
import type { ScreenpipeSession } from "./screenpipe/session.ts";

export class TrackerError extends Schema.TaggedError<TrackerError>()(
  "desktop/TrackerError",
  {
    reason: Schema.Literals([
      "historyUnavailableWhilePaused",
      "collectorUnavailable",
      "queryCancelled",
      "shuttingDown",
    ]),
  }
) {}

interface TrackerCoordinatorOptions<E> {
  readonly acquireSession: Effect.Effect<ScreenpipeSession, E, Scope.Scope>;
  readonly initiallyLocked?: boolean;
  readonly recoveryAttempts?: number;
  readonly recoveryDelay?: number;
}

interface TrackerCoordinatorState {
  readonly capturePreference: CapturePreference;
}

interface TrackerCoordinatorShape {
  readonly getStatus: Effect.Effect<ScreenObservationStatus, unknown>;
  readonly setCapturePreference: (
    preference: CapturePreference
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
    const owner = yield* Effect.scope;
    const lock = yield* Semaphore.make(1);

    // Capture belongs to this OS user and is independent of dashboard login.
    let state: TrackerCoordinatorState = {
      capturePreference: (yield* storage.load)?.capturePreference ?? "paused",
    };

    let collector: ScreenObservationStatus["collector"] = "stopped";
    let disposed = false;

    const power = {
      sleeping: false,
      locked: options.initiallyLocked ?? false,
    };

    const isSuspended = () => power.sleeping || power.locked;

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

    const historyAvailability =
      (): ScreenObservationStatus["historyAvailability"] => {
        if (state.capturePreference === "paused") {
          return "unavailableWhilePaused";
        }

        return collector === "running" ? "available" : "collectorFailed";
      };

    const status = (): ScreenObservationStatus => ({
      capturePreference: state.capturePreference,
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
        !disposed && !isSuspended() && state.capturePreference === "enabled";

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

    const getStatus = lock.withPermit(Effect.sync(status));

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

    const retryCapture = lock.withPermit(
      Effect.gen(function* () {
        yield* ensureOpen;
        recoveryAttempts = 0;

        if (state.capturePreference === "enabled" && collector === "failed") {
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
        yield* lock.withPermit(stopCollector);
      }).pipe(Effect.uninterruptible)
    );

    const handlePowerEvent: TrackerCoordinatorShape["handlePowerEvent"] = (
      event
    ) =>
      lock.withPermit(
        Effect.gen(function* () {
          yield* ensureOpen;

          if (event === "suspend") {
            power.sleeping = true;
          }

          if (event === "resume") {
            power.sleeping = false;
          }

          if (event === "lock-screen") {
            power.locked = true;
          }

          if (event === "unlock-screen") {
            power.locked = false;
          }

          yield* reconcile;
        })
      );

    yield* Effect.addFinalizer(() => shutdown);
    yield* lock.withPermit(reconcile);

    return {
      handlePowerEvent,
      getStatus,
      setCapturePreference,
      retryCapture,
      getActivitySummary,
      shutdown,
    } satisfies TrackerCoordinatorShape;
  });

/** One serialization point for capture preference, power state, and collector lifetime. */
export class TrackerCoordinator extends Context.Service<
  TrackerCoordinator,
  TrackerCoordinatorShape
>()("@recount/desktop/TrackerCoordinator") {
  static readonly layer = <E>(options: TrackerCoordinatorOptions<E>) =>
    Layer.effect(TrackerCoordinator, makeCoordinator(options));
}
