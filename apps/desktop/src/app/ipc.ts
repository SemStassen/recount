import { Context, Effect, Layer, Schema } from "effect";
import { ipcMain, session } from "electron";

import {
  TrackerTransportError,
  TrackerConnection,
} from "../connection/client.ts";
import { MainWindow } from "./main-window.ts";
import { createScreenObservationIpcHandlers } from "./screen-observation/ipc.ts";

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
      > = createScreenObservationIpcHandlers(
        tracker,
        Effect.tryPromise({
          try: async () => {
            const cookies = await session.defaultSession.cookies.get({
              url: Schema.decodeUnknownSync(Schema.String)(
                import.meta.env.VITE_SERVER_URL
              ),
            });
            const cookie = cookies.find(
              (value) =>
                value.name === "recount.session_token" ||
                value.name === "__Secure-recount.session_token"
            );
            return cookie === undefined
              ? undefined
              : `${cookie.name}=${cookie.value}`;
          },
          catch: (cause) => new TrackerTransportError({ cause }),
        })
      );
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
