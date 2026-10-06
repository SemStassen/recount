import type { Schema } from "effect";
import { Effect, FiberSet, Layer, Record } from "effect";

import { RecorderConnection } from "../../shared/recorder-connection/client.ts";
import type { ApplicationIpcOperation } from "../bridge/application-bridge.ts";
import { MainWindow } from "./main-window.ts";
import { createRecordedActivityIpcHandlers } from "./recorded-activity/handlers.ts";
import { createWorkSuggestionIpcHandlers } from "./work-suggestions/handlers.ts";
import { WorkSuggestionHost } from "./work-suggestions/host.ts";

interface InvokeEvent {
  readonly sender: {
    readonly id: number;
  };
}

/** Electron registration with only the event fields application handlers consume. */
interface IpcRegistration {
  readonly handle: (
    channel: ApplicationIpcOperation["channel"],
    listener: (
      event: InvokeEvent,
      ...args: ReadonlyArray<Schema.Json | undefined>
    ) => Promise<Schema.Json>
  ) => void;
  readonly removeHandler: (channel: ApplicationIpcOperation["channel"]) => void;
}

/** Registers application IPC for the lifetime of the layer's scope. */
export const ApplicationIpcLayer = (registration: IpcRegistration) =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      const recorder = yield* RecorderConnection;
      const window = yield* MainWindow;
      const suggestions = yield* WorkSuggestionHost;
      const run = yield* FiberSet.makeRuntimePromise();

      const handlers = {
        ...createRecordedActivityIpcHandlers(recorder),
        ...createWorkSuggestionIpcHandlers(suggestions),
      };

      const register = <Channel extends ApplicationIpcOperation["channel"]>(
        channel: Channel,
        handler: (typeof handlers)[Channel]
      ) =>
        Effect.acquireRelease(
          Effect.sync(() => {
            registration.handle(channel, async (event, ...args) => {
              if (!window.isTrustedSender(event.sender.id)) {
                throw new Error(
                  "Application IPC is only available to the main window."
                );
              }

              return await run(handler(...args));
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
