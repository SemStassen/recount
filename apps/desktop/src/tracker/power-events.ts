import { Effect, Layer } from "effect";
import { powerMonitor } from "electron";

import { TrackerCapture } from "./capture.ts";

/** Applies sleep and screen-lock events to capture eligibility for the tracker lifetime. */
export const TrackerPowerEventsLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const capture = yield* TrackerCapture;
    const scope = yield* Effect.scope;
    const run = (effect: Effect.Effect<unknown, unknown>) => {
      Effect.runFork(
        effect.pipe(
          Effect.catchCause((cause) =>
            Effect.logError("[tracker] operation failed", cause)
          ),
          Effect.forkIn(scope)
        )
      );
    };
    const suspend = () => {
      run(capture.handlePowerEvent("suspend"));
    };
    const lock = () => {
      run(capture.handlePowerEvent("lock-screen"));
    };
    const resume = () => {
      run(capture.handlePowerEvent("resume"));
    };
    const unlock = () => {
      run(capture.handlePowerEvent("unlock-screen"));
    };
    powerMonitor.on("suspend", suspend);
    powerMonitor.on("lock-screen", lock);
    powerMonitor.on("resume", resume);
    powerMonitor.on("unlock-screen", unlock);
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        powerMonitor.removeListener("suspend", suspend);
        powerMonitor.removeListener("lock-screen", lock);
        powerMonitor.removeListener("resume", resume);
        powerMonitor.removeListener("unlock-screen", unlock);
      })
    );
  })
);
