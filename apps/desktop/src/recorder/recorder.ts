import type {
  RecordedActivitySummary,
  RecordedActivitySummaryQuery,
  RecordedActivityStatus,
} from "@recount/app-ui/host";
import type { Scope } from "effect";
import { Cause, Context, Effect, Exit, Fiber, Layer, Semaphore } from "effect";

import { RecordedActivityEvidenceError } from "../shared/recorded-activity-contracts.ts";
import type {
  RecordedActivityEvidence,
  RecordedActivityEvidenceQuery,
} from "../shared/recorded-activity-contracts.ts";
import { acquireCollector } from "./collector.ts";
import { RecorderError } from "./errors.ts";
import type { RecorderPreferenceStoreError } from "./errors.ts";
import { RecorderPreferenceStore } from "./preference-store.ts";
import type { ScreenpipeSession } from "./screenpipe/session.ts";

interface RecorderOptions<E> {
  readonly acquireSession: Effect.Effect<ScreenpipeSession, E, Scope.Scope>;
  readonly initiallyLocked?: boolean;
  readonly recoveryAttempts?: number;
  readonly recoveryDelay?: number;
}

interface RecorderState {
  captureEnabled: boolean;
  screenpipeState: "stopped" | "starting" | "running" | "failed";
  shuttingDown: boolean;
  sleeping: boolean;
  locked: boolean;
  recoveryAttempts: number;
}

interface RecorderShape {
  readonly start: Effect.Effect<void, RecorderError>;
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

// Intentional cancellation is a completed startup attempt, not a failure
// of the caller or recorder runtime. Actual failures update state in the owner.
const awaitStartup = (fiber: Fiber.Fiber<void> | null) =>
  fiber === null ? Effect.void : Fiber.await(fiber).pipe(Effect.asVoid);

const makeRecorder = <E>(options: RecorderOptions<E>) =>
  Effect.gen(function* () {
    const storage = yield* RecorderPreferenceStore;
    const owner = yield* Effect.scope;
    const lock = yield* Semaphore.make(1);

    // Capture belongs to this OS user and is independent of UI authentication.
    const state: RecorderState = {
      captureEnabled: (yield* storage.load)?.captureEnabled ?? false,
      screenpipeState: "stopped",
      shuttingDown: false,
      sleeping: false,
      locked: options.initiallyLocked ?? false,
      recoveryAttempts: 0,
    };

    const ensureOpen = Effect.suspend(() =>
      state.shuttingDown
        ? Effect.fail(new RecorderError({ reason: "shuttingDown" }))
        : Effect.void
    );

    const historyAvailability =
      (): RecordedActivityStatus["historyAvailability"] => {
        if (!state.captureEnabled) {
          return "unavailableWhileDisabled";
        }

        return state.screenpipeState === "running"
          ? "available"
          : "captureUnavailable";
      };

    const status = (): RecordedActivityStatus => ({
      captureEnabled: state.captureEnabled,
      captureState:
        state.screenpipeState === "running" ? "ready" : state.screenpipeState,
      historyAvailability: historyAvailability(),
    });

    let isStarted = false;

    const canCapture = () =>
      isStarted &&
      !state.shuttingDown &&
      !state.sleeping &&
      !state.locked &&
      state.captureEnabled;

    const canRecover = () => canCapture() && state.screenpipeState === "failed";

    let recoveryFiber: Fiber.Fiber<void> | undefined;

    const collector = yield* acquireCollector({
      acquireSession: options.acquireSession,
      serialize: (operation) => lock.withPermit(operation),
      onReady: Effect.sync(() => {
        state.screenpipeState = "running";
      }),
      onExit: Effect.suspend(() => {
        if (state.shuttingDown) {
          return Effect.void;
        }

        state.screenpipeState = "failed";

        return scheduleRecovery;
      }),
    });

    const stopCollector = Effect.gen(function* () {
      if (recoveryFiber !== undefined) {
        yield* Fiber.interrupt(recoveryFiber);
        recoveryFiber = undefined;
      }

      state.screenpipeState = "stopped";
      yield* collector.stop;
    }).pipe(Effect.uninterruptible);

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

              state.screenpipeState = "stopped";
              yield* reconcileCapture;
            })
          )
        ),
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

    const reconcileCapture = Effect.gen(function* () {
      if (!canCapture()) {
        yield* stopCollector;
      } else if (state.screenpipeState === "stopped") {
        state.screenpipeState = "starting";

        return yield* collector.start;
      }

      return null;
    });

    const getCaptureStatus = lock.withPermit(Effect.sync(status));

    const setCaptureEnabled = (isEnabled: boolean) =>
      lock
        .withPermit(
          Effect.gen(function* () {
            yield* ensureOpen;

            // Disable takes effect even if saving fails. Enable must be saved first.
            if (!isEnabled) {
              state.captureEnabled = isEnabled;
              yield* stopCollector;
            }

            yield* storage.save({ captureEnabled: isEnabled });
            state.captureEnabled = isEnabled;
            state.recoveryAttempts = 0;

            return yield* reconcileCapture;
          })
        )
        .pipe(Effect.flatMap(awaitStartup), Effect.andThen(getCaptureStatus));

    const retryCapture = lock
      .withPermit(
        Effect.gen(function* () {
          yield* ensureOpen;
          state.recoveryAttempts = 0;

          if (state.captureEnabled && state.screenpipeState === "failed") {
            state.screenpipeState = "stopped";

            return yield* reconcileCapture;
          }

          return null;
        })
      )
      .pipe(Effect.flatMap(awaitStartup), Effect.andThen(getCaptureStatus));

    const queryHistory = <A, QueryError, AcquisitionError>(
      fork: Effect.Effect<Fiber.Fiber<A, QueryError>, AcquisitionError>
    ): Effect.Effect<A, RecorderError | RecordedActivityEvidenceError> =>
      Effect.acquireUseRelease(
        lock.withPermit(
          Effect.suspend(() => {
            if (state.shuttingDown) {
              return Effect.fail(new RecorderError({ reason: "shuttingDown" }));
            }

            if (!state.captureEnabled) {
              return Effect.fail(
                new RecorderError({
                  reason: "historyUnavailableWhileDisabled",
                })
              );
            }

            if (state.screenpipeState !== "running") {
              return Effect.fail(
                new RecorderError({ reason: "screenpipeUnavailable" })
              );
            }

            return fork.pipe(
              Effect.mapError(
                () => new RecorderError({ reason: "screenpipeUnavailable" })
              )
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
      queryHistory(collector.forkQuery(query)).pipe(
        Effect.mapError((error) =>
          error instanceof RecordedActivityEvidenceError
            ? new RecorderError({ reason: "screenpipeUnavailable" })
            : error
        )
      );

    const getRecordedActivityEvidence = (
      query: RecordedActivityEvidenceQuery
    ) => queryHistory(collector.forkEvidenceQuery(query));

    const shutdown = yield* Effect.cached(
      Effect.gen(function* () {
        state.shuttingDown = true;
        yield* lock.withPermit(stopCollector);
      }).pipe(Effect.uninterruptible)
    );

    const handlePowerEvent: RecorderShape["handlePowerEvent"] = (event) =>
      lock
        .withPermit(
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

            return yield* reconcileCapture;
          })
        )
        .pipe(Effect.flatMap(awaitStartup));

    const start = yield* Effect.cached(
      lock
        .withPermit(
          Effect.gen(function* () {
            yield* ensureOpen;
            isStarted = true;

            return yield* reconcileCapture;
          })
        )
        .pipe(Effect.flatMap(awaitStartup))
    );

    yield* Effect.addFinalizer(() => shutdown);

    return {
      start,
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
  static readonly layer = <E>(options: RecorderOptions<E>) =>
    Layer.effect(Recorder, makeRecorder(options));
}
