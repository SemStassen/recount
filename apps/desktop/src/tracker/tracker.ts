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

interface TrackerOptions<E> {
  readonly acquireSession: Effect.Effect<ScreenpipeSession, E, Scope.Scope>;
  readonly initiallyLocked?: boolean;
  readonly recoveryAttempts?: number;
  readonly recoveryDelay?: number;
}

interface TrackerState {
  capturePreference: CapturePreference;
  collector: ScreenObservationStatus["collector"];
  shuttingDown: boolean;
  sleeping: boolean;
  locked: boolean;
  recoveryAttempts: number;
}

interface TrackerShape {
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

const makeTracker = <E>(options: TrackerOptions<E>) =>
  Effect.gen(function* () {
    const storage = yield* TrackerPreferenceStore;
    const owner = yield* Effect.scope;
    const lock = yield* Semaphore.make(1);

    // Capture belongs to this OS user and is independent of UI authentication.
    const state: TrackerState = {
      capturePreference: (yield* storage.load)?.capturePreference ?? "paused",
      collector: "stopped",
      shuttingDown: false,
      sleeping: false,
      locked: options.initiallyLocked ?? false,
      recoveryAttempts: 0,
    };

    const ensureOpen = Effect.suspend(() =>
      state.shuttingDown
        ? Effect.fail(new TrackerError({ reason: "shuttingDown" }))
        : Effect.void
    );

    const historyAvailability =
      (): ScreenObservationStatus["historyAvailability"] => {
        if (state.capturePreference === "paused") {
          return "unavailableWhilePaused";
        }

        return state.collector === "running" ? "available" : "collectorFailed";
      };

    const status = (): ScreenObservationStatus => ({
      capturePreference: state.capturePreference,
      collector: state.collector,
      historyAvailability: historyAvailability(),
    });

    const canCapture = () =>
      !state.shuttingDown &&
      !state.sleeping &&
      !state.locked &&
      state.capturePreference === "enabled";

    const canRecover = () => canCapture() && state.collector === "failed";

    let recoveryFiber: Fiber.Fiber<void> | undefined;

    const collectorContext = yield* Layer.build(
      Collector.layer({
        acquireSession: options.acquireSession,
        serialize: (operation) => lock.withPermit(operation),
        onExit: Effect.suspend(() => {
          if (state.shuttingDown) {
            return Effect.void;
          }

          state.collector = "failed";

          return scheduleRecovery;
        }),
      })
    );

    const collector = Context.get(collectorContext, Collector);

    const stopCollector = Effect.gen(function* () {
      if (recoveryFiber !== undefined) {
        yield* Fiber.interrupt(recoveryFiber);
        recoveryFiber = undefined;
      }

      state.collector = "stopped";
      yield* collector.stop;
    }).pipe(Effect.uninterruptible);

    const startCollector = Effect.gen(function* () {
      state.collector = "starting";
      yield* collector.start;
      state.collector = "running";
    });

    // An unexpected exit marks capture failed. Recovery waits, rechecks eligibility,
    // and reconciles capture under the same lock as preference and power changes.
    const scheduleRecovery: Effect.Effect<void> = Effect.suspend(() => {
      if (
        !canRecover() ||
        state.recoveryAttempts >= (options.recoveryAttempts ?? 3)
      ) {
        return Effect.void;
      }

      state.recoveryAttempts += 1;

      return Effect.sleep(
        (options.recoveryDelay ?? 1000) * state.recoveryAttempts
      ).pipe(
        Effect.andThen(
          lock.withPermit(
            Effect.gen(function* () {
              recoveryFiber = undefined;

              if (!canRecover()) {
                return;
              }

              state.collector = "stopped";
              yield* reconcileCapture;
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

    const reconcileCapture = Effect.gen(function* () {
      if (!canCapture()) {
        yield* stopCollector;
      } else if (state.collector === "stopped") {
        yield* startCollector.pipe(
          Effect.catchCause((cause) =>
            Effect.sync(() => {
              state.collector = "failed";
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

          // Pause takes effect even if saving fails. Enable must be saved first.
          if (preference === "paused") {
            state.capturePreference = preference;
            yield* stopCollector;
          }

          yield* storage.save({ capturePreference: preference });
          state.capturePreference = preference;
          state.recoveryAttempts = 0;
          yield* reconcileCapture;

          return status();
        })
      );

    const retryCapture = lock.withPermit(
      Effect.gen(function* () {
        yield* ensureOpen;
        state.recoveryAttempts = 0;

        if (
          state.capturePreference === "enabled" &&
          state.collector === "failed"
        ) {
          state.collector = "stopped";
          yield* reconcileCapture;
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
            if (state.shuttingDown) {
              return Effect.fail(new TrackerError({ reason: "shuttingDown" }));
            }

            if (state.capturePreference === "paused") {
              return Effect.fail(
                new TrackerError({
                  reason: "historyUnavailableWhilePaused",
                })
              );
            }

            if (state.collector !== "running") {
              return Effect.fail(
                new TrackerError({ reason: "collectorUnavailable" })
              );
            }

            return collector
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
        state.shuttingDown = true;
        yield* lock.withPermit(stopCollector);
      }).pipe(Effect.uninterruptible)
    );

    const handlePowerEvent: TrackerShape["handlePowerEvent"] = (event) =>
      lock.withPermit(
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

          yield* reconcileCapture;
        })
      );

    yield* Effect.addFinalizer(() => shutdown);
    yield* lock.withPermit(reconcileCapture);

    return {
      handlePowerEvent,
      getStatus,
      setCapturePreference,
      retryCapture,
      getActivitySummary,
      shutdown,
    } satisfies TrackerShape;
  });

/** One serialization point for capture preference, power state, and collector lifetime. */
export class Tracker extends Context.Service<Tracker, TrackerShape>()(
  "@recount/desktop/TrackerCoordinator"
) {
  static readonly layer = <E>(options: TrackerOptions<E>) =>
    Layer.effect(Tracker, makeTracker(options));
}
