import { Effect, FiberSet, Layer, Record, Schema } from "effect";

import type { DesktopIpcChannel } from "../ipc/contracts.ts";
import {
  agentActivityIpcHandlers,
  dailyReviewIpcHandlers,
  recordedActivityIpcHandlers,
  workSuggestionsIpcHandlers,
} from "./ipc-handlers.ts";
import type { DesktopIpcHandler } from "./ipc-handlers.ts";
import { MainWindow } from "./main-window.ts";

class DesktopIpcError extends Schema.TaggedError<DesktopIpcError>()(
  "desktop/IpcError",
  {}
) {
  override readonly message = "Desktop request failed.";
}

interface InvokeEvent {
  readonly sender: {
    readonly id: number;
  };
}

interface IpcRegistration {
  readonly handle: (
    channel: DesktopIpcChannel,
    listener: (
      event: InvokeEvent,
      ...args: ReadonlyArray<Schema.Json | undefined>
    ) => Promise<Schema.Json>
  ) => void;
  readonly removeHandler: (channel: DesktopIpcChannel) => void;
}

export const desktopIpcLayer = (registration: IpcRegistration) =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      const mainWindow = yield* MainWindow;
      const run = yield* FiberSet.makeRuntimePromise();

      const handlers = {
        ...(yield* recordedActivityIpcHandlers),
        ...(yield* workSuggestionsIpcHandlers),
        ...(yield* dailyReviewIpcHandlers),
        ...(yield* agentActivityIpcHandlers),
      } satisfies Record<DesktopIpcChannel, DesktopIpcHandler>;

      for (const [channel, handler] of Record.toEntries(handlers)) {
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            registration.handle(channel, async (event, ...args) => {
              if (!mainWindow.isTrustedSender(event.sender.id)) {
                throw new Error(
                  "Desktop IPC is only available to the main window."
                );
              }

              const operation = handler.handle(...args);

              return await run(
                (handler.lifetime === "process"
                  ? operation
                  : mainWindow.withRenderer(operation)
                ).pipe(
                  Effect.catchDefect((cause) =>
                    Effect.logError("[desktop] IPC defect.", cause).pipe(
                      Effect.andThen(Effect.fail(new DesktopIpcError()))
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
