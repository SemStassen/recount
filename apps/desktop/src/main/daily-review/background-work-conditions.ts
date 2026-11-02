import { Context, Effect, Layer } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { powerMonitor } from "electron";

interface BackgroundWorkConditionsShape {
  readonly allowsWork: Effect.Effect<boolean>;
}

/**
 * Whether the Mac can do work that nobody asked for. It cannot when the Mac is hot or Low Power
 * Mode is on. Electron does not expose Low Power Mode, so the app reads it from `pmset`. If a Mac
 * does not report it, it counts as off.
 */
export class BackgroundWorkConditions extends Context.Service<
  BackgroundWorkConditions,
  BackgroundWorkConditionsShape
>()("@recount/desktop/BackgroundWorkConditions") {
  static readonly layer = Layer.effect(
    BackgroundWorkConditions,
    Effect.gen(function* () {
      const childProcessSpawner =
        yield* ChildProcessSpawner.ChildProcessSpawner;

      const isLowPowerMode = childProcessSpawner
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
}
