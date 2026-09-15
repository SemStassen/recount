import { Context, Effect, Layer } from "effect";
import { ipcMain } from "electron";

import { TrackerConnection } from "../connection/client.ts";
import { MainWindow } from "./main-window.ts";
import {
  createScreenObservationIpcHandlers,
  readSessionCredential,
} from "./screen-observation/ipc.ts";

/** Owns desktop IPC registration, sender validation, and handler cleanup. */
export class DesktopIpc extends Context.Service<
  DesktopIpc,
  {
    readonly stop: Effect.Effect<void>;
  }
>()("@recount/desktop/DesktopIpc") {
  static readonly layer = Layer.effect(
    DesktopIpc,
    Effect.gen(function* () {
      const tracker = yield* TrackerConnection;
      const window = yield* MainWindow;
      const registered = new Set<string>();

      const stop = Effect.sync(() => {
        for (const channel of registered) {
          ipcMain.removeHandler(channel);
          registered.delete(channel);
        }
      });

      // Register cleanup first, including when a later channel fails to register.
      yield* Effect.addFinalizer(() => stop);

      const handlers: Record<
        string,
        (...args: Array<unknown>) => Effect.Effect<unknown>
      > = createScreenObservationIpcHandlers(tracker, readSessionCredential);

      for (const [channel, handler] of Object.entries(handlers)) {
        yield* Effect.sync(() => {
          ipcMain.handle(
            channel,
            async (event, ...args: Array<unknown>) =>
              await Effect.runPromise(
                Effect.gen(function* () {
                  if (
                    !registered.has(channel) ||
                    !(yield* window.isTrustedSender(event.sender.id))
                  ) {
                    return yield* Effect.die(
                      new Error(
                        "Desktop IPC is only available to the main window."
                      )
                    );
                  }

                  return yield* handler(...args);
                })
              )
          );
          registered.add(channel);
        });
      }

      return { stop };
    })
  );
}
