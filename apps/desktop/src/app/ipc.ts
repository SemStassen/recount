import { Context, Effect, Layer } from "effect";

import { TrackerConnection } from "../connection/client.ts";
import type { RequestResponseChannels } from "./ipc-contract.ts";
import type { IpcRegistration } from "./ipc-registration.ts";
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
  static readonly layer = (registration: IpcRegistration) =>
    Layer.effect(
      DesktopIpc,
      Effect.gen(function* () {
        const tracker = yield* TrackerConnection;
        const window = yield* MainWindow;
        const registered = new Set<keyof RequestResponseChannels>();

        const stop = Effect.sync(() => {
          for (const channel of registered) {
            registration.removeHandler(channel);
            registered.delete(channel);
          }
        });

        // Register cleanup first, including when a later channel fails to register.
        yield* Effect.addFinalizer(() => stop);

        const handlers = createScreenObservationIpcHandlers(
          tracker,
          readSessionCredential
        );

        const handle = <Channel extends keyof RequestResponseChannels>(
          channel: Channel,
          handler: (typeof handlers)[Channel]
        ) =>
          Effect.sync(() => {
            registration.handle(
              channel,
              async (event, ...args) =>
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

        yield* handle(
          "screenObservation:getActivitySummary",
          handlers["screenObservation:getActivitySummary"]
        );
        yield* handle(
          "screenObservation:getStatus",
          handlers["screenObservation:getStatus"]
        );
        yield* handle(
          "screenObservation:retryCapture",
          handlers["screenObservation:retryCapture"]
        );
        yield* handle(
          "screenObservation:setCapturePreference",
          handlers["screenObservation:setCapturePreference"]
        );
        yield* handle(
          "screenObservation:syncSession",
          handlers["screenObservation:syncSession"]
        );

        return { stop };
      })
    );
}
