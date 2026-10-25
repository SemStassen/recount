import { Effect, Layer } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { powerMonitor } from "electron";

import { BackgroundWorkConditions } from "./background-generation.ts";

/**
 * Background work waits while the Mac runs hot or Low Power Mode is on. Electron exposes no
 * Low Power Mode state, so it is read from `pmset`; Macs that do not report it count as off.
 */
export const BackgroundWorkConditionsElectronLayer = Layer.effect(
  BackgroundWorkConditions,
  Effect.gen(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const isLowPowerMode = spawner
      .string(ChildProcess.make("/usr/bin/pmset", ["-g"]))
      .pipe(
        Effect.map((output) => /^\s*lowpowermode\s+1\s*$/mu.test(output)),
        Effect.tapError((error) =>
          Effect.logWarning("[desktop] could not read Low Power Mode.", error)
        ),
        Effect.orElseSucceed(() => false)
      );

    return BackgroundWorkConditions.of({
      allowsWork: Effect.gen(function* () {
        const thermalState = powerMonitor.getCurrentThermalState();

        if (thermalState === "serious" || thermalState === "critical") {
          return false;
        }

        return !(yield* isLowPowerMode);
      }),
    });
  })
);
