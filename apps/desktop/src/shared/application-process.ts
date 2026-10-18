import { Effect } from "effect";
import { ChildProcess } from "effect/process";
import { app } from "electron";

import { recorderArgument } from "./process-arguments.ts";

// Electron forwards these arguments to the existing application main process through its singleton lock.
// Keep encoding and detection together so callers never need the wire flag.
const quitApplicationArgument = "--quit-application";

export const isApplicationQuitRequested = (
  args: ReadonlyArray<string>
): boolean => args.includes(quitApplicationArgument);

/** Launch the application runtime in another process from the same desktop product package. */
const launchApplicationProcess = Effect.fn("desktop/launchApplicationProcess")(
  function* (args: ReadonlyArray<string>) {
    const child = yield* ChildProcess.make(
      process.execPath,
      app.isPackaged ? args : [app.getAppPath(), ...args],
      {
        detached: true,
        stdin: "ignore",
        stdout: "ignore",
        stderr: "ignore",
        extendEnv: true,
      }
    );

    // Unreferencing also releases scoped termination ownership in the Effect spawner.
    yield* Effect.asVoid(child.unref);
  },
  Effect.scoped
);

export const launchApplication = launchApplicationProcess([]);

/** The recorder owns its lifetime after the dashboard launches it. */
export const launchRecorder = launchApplicationProcess([recorderArgument]);

/** Ask the application main process to quit; its existing instance handles the singleton message. */
export const quitApplication = launchApplicationProcess([
  quitApplicationArgument,
]);
