import { Effect, FiberSet, Layer } from "effect";
import { powerMonitor } from "electron";

import { Recorder } from "./recorder.ts";

/** Applies sleep and screen-lock events to capture eligibility for the recorder lifetime. */
export const recorderPowerEventsLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const recorder = yield* Recorder;
    const dispatch = yield* FiberSet.makeRuntime();

    const run = <A, E>(effect: Effect.Effect<A, E>) => {
      dispatch(
        effect.pipe(
          Effect.catchCause((cause) =>
            Effect.logError("[recorder] operation failed", cause)
          )
        )
      );
    };

    const suspend = () => {
      run(recorder.handlePowerEvent("suspend"));
    };

    const lock = () => {
      run(recorder.handlePowerEvent("lock-screen"));
    };

    const resume = () => {
      run(recorder.handlePowerEvent("resume"));
    };

    const unlock = () => {
      run(recorder.handlePowerEvent("unlock-screen"));
    };

    yield* Effect.acquireRelease(
      Effect.sync(() => {
        powerMonitor.on("suspend", suspend);
        powerMonitor.on("lock-screen", lock);
        powerMonitor.on("resume", resume);
        powerMonitor.on("unlock-screen", unlock);
      }),
      () =>
        Effect.sync(() => {
          powerMonitor.removeListener("suspend", suspend);
          powerMonitor.removeListener("lock-screen", lock);
          powerMonitor.removeListener("resume", resume);
          powerMonitor.removeListener("unlock-screen", unlock);
        })
    );

    // Subscribe first, then sample the current state before the root starts capture.
    yield* recorder.handlePowerEvent(
      powerMonitor.getSystemIdleState(1) === "locked"
        ? "lock-screen"
        : "unlock-screen"
    );
  })
);
