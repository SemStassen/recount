import { Effect, Layer } from "effect";
import { powerMonitor } from "electron";

import { Tracker } from "./tracker.ts";

/** Applies sleep and screen-lock events to capture eligibility for the tracker lifetime. */
export const TrackerPowerEventsLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const tracker = yield* Tracker;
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
      run(tracker.handlePowerEvent("suspend"));
    };

    const lock = () => {
      run(tracker.handlePowerEvent("lock-screen"));
    };

    const resume = () => {
      run(tracker.handlePowerEvent("resume"));
    };

    const unlock = () => {
      run(tracker.handlePowerEvent("unlock-screen"));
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
  })
);
