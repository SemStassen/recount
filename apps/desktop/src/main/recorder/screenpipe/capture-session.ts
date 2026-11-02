import { Effect, Result } from "effect";

import { failureDiagnostic } from "../recording-engine-diagnostics.ts";
import type { RecordingEngineDiagnostic } from "../recording-engine-diagnostics.ts";
import { RecordingEngineFailure } from "../recording-engine.ts";
import type { CaptureAccessMode, CaptureSession } from "../recording-engine.ts";
import { ScreenpipeClient } from "./client.ts";
import type { ScreenpipeHealthObservation } from "./health-observation.ts";
import { awaitScreenpipeReadiness } from "./process.ts";
import type { ScreenpipeProcess } from "./process.ts";

export interface ScreenpipeCaptureOptions {
  readonly engine: ScreenpipeProcess;
  readonly health: ScreenpipeHealthObservation;
  readonly record: (event: RecordingEngineDiagnostic) => Effect.Effect<void>;
  readonly requireAccess: (
    access: CaptureAccessMode
  ) => Effect.Effect<void, RecordingEngineFailure>;
}

/**
 * Starts visual capture in the caller's scope. When the scope is released,
 * capture stops and the engine continues to serve history. If the engine does
 * not acknowledge the stop, it is killed, so it cannot continue to capture.
 */
export const acquireScreenpipeCapture = Effect.fn("acquireScreenpipeCapture")(
  function* (
    { engine, health, record, requireAccess }: ScreenpipeCaptureOptions,
    access: CaptureAccessMode
  ) {
    const screenpipeClient = yield* ScreenpipeClient;

    yield* requireAccess(access);
    yield* record({ event: "starting", capture: "starting" });

    yield* Effect.addFinalizer(() =>
      Effect.gen(function* () {
        if (yield* engine.isRunning) {
          const stopped = yield* screenpipeClient
            .setCaptureEnabled(false)
            .pipe(Effect.result);

          // A failed stop cannot leave capture active behind a disabled setting.
          if (Result.isFailure(stopped)) {
            yield* engine.kill;
          }
        }

        yield* record({ event: "stopped", capture: "stopped" });
      })
    );

    yield* screenpipeClient
      .setCaptureEnabled(true, access === "request")
      .pipe(
        Effect.mapError(
          (cause) =>
            new RecordingEngineFailure({ reason: "unavailable", cause })
        )
      );
    yield* awaitScreenpipeReadiness(engine, screenpipeClient.checkCaptureReady);
    yield* record({ event: "ready", capture: "ready" });

    const captureHealth = yield* health.observeCapture;

    return {
      waitForFailure: captureHealth.waitForFailure.pipe(
        Effect.raceFirst(engine.exited),
        Effect.tapError((failure) =>
          record({
            event: "failed",
            capture: "failed",
            ...failureDiagnostic(failure),
          })
        )
      ),
    } satisfies CaptureSession;
  },
  (effect, { record }) =>
    Effect.tapError(effect, (failure) =>
      record({
        event: "failed",
        capture: "failed",
        ...failureDiagnostic(failure),
      })
    )
);
