import type { Schema } from "effect";
import { Data, Effect, FiberSet, Layer, Record } from "effect";

import { RecorderConnection } from "../../shared/recorder-connection/client.ts";
import type { ApplicationIpcOperation } from "../bridge/application-bridge.ts";
import {
  createRecordedActivityIpcHandlers,
  createWorkSuggestionIpcHandlers,
} from "./ipc-handlers.ts";
import type { ApplicationIpcHandler } from "./ipc-handlers.ts";
import { MainWindow } from "./main-window.ts";
import { WorkSuggestionHost } from "./work-suggestions/work-suggestion-host.ts";

class ApplicationIpcError extends Data.TaggedError(
  "desktop/ApplicationIpcError"
) {
  override readonly message = "Application request failed.";
}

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
      } satisfies Record<
        ApplicationIpcOperation["channel"],
        ApplicationIpcHandler
      >;

      for (const [channel, handler] of Record.toEntries(handlers)) {
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            registration.handle(channel, async (event, ...args) => {
              if (!window.isTrustedSender(event.sender.id)) {
                throw new Error(
                  "Application IPC is only available to the main window."
                );
              }

              const operation = handler.handle(...args);

              return await run(
                (handler.lifetime === "application"
                  ? operation
                  : window.withRenderer(operation)
                ).pipe(
                  Effect.catchDefect((cause) =>
                    Effect.logError("[application] IPC defect.", cause).pipe(
                      Effect.andThen(Effect.fail(new ApplicationIpcError()))
                    )
                  )
                )
              );
            });
          }),
          () =>
            Effect.sync(() => {
              registration.removeHandler(channel);
            })
        );
      }
    })
  );
