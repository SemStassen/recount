import { Deferred, Effect, Predicate, Result } from "effect";
import type { Context } from "effect";

import type { RecordingEngineDiagnostic } from "../recording-engine-diagnostics.ts";
import { RecordingEngineFailure } from "../recording-engine.ts";
import type { ScreenpipeClient } from "./client.ts";

type HealthState =
  | "healthy"
  | "healthTimeout"
  | "healthRequestFailed"
  | "captureUnhealthy"
  | "databaseWriteIdle";

export type ScreenpipeHealthObservation = Effect.Success<
  ReturnType<typeof acquireScreenpipeHealthObservation>
>;

/** One recording engine-owned sampler. Capture observation exists only after fresh readiness. */
export const acquireScreenpipeHealthObservation = (
  check: Context.Service.Shape<typeof ScreenpipeClient>["getHealth"],
  record: (event: RecordingEngineDiagnostic) => Effect.Effect<void>
) =>
  Effect.sync(() => {
    let processFailures = 0;
    let previousProcess: HealthState = "healthy";

    interface CaptureObservation {
      readonly failed: Deferred.Deferred<never, RecordingEngineFailure>;
      failures: number;
      previous: HealthState;
    }

    let capture: CaptureObservation | undefined;

    const report = (
      subject: "recordingEngine" | "capture",
      state: HealthState,
      failures: number,
      previous: HealthState
    ) =>
      state !== "healthy" || state !== previous
        ? record(
            state === "healthy"
              ? { event: "healthRecovered", subject }
              : {
                  event: "healthWarning",
                  subject,
                  reason: state,
                  consecutiveFailures: failures,
                }
          )
        : Effect.void;

    const sample = Effect.gen(function* () {
      yield* Effect.sleep("10 seconds");

      const observed = capture;

      const health = yield* check.pipe(
        Effect.timeout("5 seconds"),
        Effect.result
      );

      if (Result.isFailure(health)) {
        const reason = Predicate.isTagged(health.failure, "TimeoutError")
          ? "healthTimeout"
          : "healthRequestFailed";

        processFailures += 1;
        yield* report(
          "recordingEngine",
          reason,
          processFailures,
          previousProcess
        );
        previousProcess = reason;

        if (processFailures >= 3) {
          return yield* new RecordingEngineFailure({
            reason,
            cause: "Recording engine failed three consecutive health checks",
          });
        }

        return yield* Effect.void;
      }

      processFailures = 0;
      yield* report("recordingEngine", "healthy", 0, previousProcess);
      previousProcess = "healthy";

      if (!observed || capture !== observed) {
        return yield* Effect.void;
      }

      let state: HealthState = "captureUnhealthy";

      if (health.success.frame_status === "ok") {
        state = health.success.vision_db_write_stalled
          ? "databaseWriteIdle"
          : "healthy";
      }

      observed.failures =
        state === "captureUnhealthy" ? observed.failures + 1 : 0;

      // A static, deduplicated screen can have no unique DB writes despite a healthy heartbeat.
      if (state !== observed.previous || state === "captureUnhealthy") {
        yield* report("capture", state, observed.failures, observed.previous);
      }

      observed.previous = state;

      if (observed.failures >= 3) {
        yield* Deferred.fail(
          observed.failed,
          new RecordingEngineFailure({
            reason: "captureUnhealthy",
            cause: "Capture failed three consecutive health checks",
          })
        );
      }

      return yield* Effect.void;
    });

    return {
      // The recording engine owner runs this single observation alongside process exit.
      waitForFailure: sample.pipe(Effect.forever),
      observeCapture: Effect.gen(function* () {
        const observed: CaptureObservation = {
          failed: yield* Deferred.make<never, RecordingEngineFailure>(),
          failures: 0,
          previous: "healthy",
        };

        capture = observed;
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            if (capture === observed) {
              capture = undefined;
            }
          })
        );

        return { waitForFailure: Deferred.await(observed.failed) };
      }),
    };
  });
