import type { Schema } from "effect";
import { Effect, Layer, Record } from "effect";

import { TrackerConnection } from "../../shared/tracker-connection/client.ts";
import type { IpcInvokeChannels } from "../bridge/desktop-bridge.ts";
import { MainWindow } from "./main-window.ts";
import { createScreenObservationIpcHandlers } from "./screen-observation-handlers.ts";

interface InvokeEvent {
  readonly sender: {
    readonly id: number;
  };
}

/** Electron registration with only the event fields desktop handlers consume. */
export interface IpcRegistration {
  readonly handle: (
    channel: keyof IpcInvokeChannels,
    listener: (
      event: InvokeEvent,
      ...args: ReadonlyArray<Schema.Json | undefined>
    ) => Promise<Schema.Json>
  ) => void;
  readonly removeHandler: (channel: keyof IpcInvokeChannels) => void;
}

/** Registers desktop IPC for the lifetime of the layer's scope. */
export const DesktopIpcLayer = (registration: IpcRegistration) =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      const tracker = yield* TrackerConnection;
      const window = yield* MainWindow;
      const handlers = createScreenObservationIpcHandlers(tracker);

      const register = <Channel extends keyof IpcInvokeChannels>(
        channel: Channel,
        handler: (typeof handlers)[Channel]
      ) =>
        Effect.acquireRelease(
          Effect.sync(() => {
            registration.handle(channel, async (event, ...args) => {
              if (!window.isTrustedSender(event.sender.id)) {
                throw new Error(
                  "Desktop IPC is only available to the main window."
                );
              }

              return await Effect.runPromise(handler(...args));
            });
          }),
          () =>
            Effect.sync(() => {
              registration.removeHandler(channel);
            })
        );

      for (const channel of Record.keys(handlers)) {
        yield* register(channel, handlers[channel]);
      }
    })
  );
