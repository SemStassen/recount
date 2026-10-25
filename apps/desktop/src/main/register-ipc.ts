import type { Schema } from "effect";
import { Data, Effect, FiberSet, Layer, Record } from "effect";

import type { DesktopIpcOperation } from "../ipc/contracts.ts";
import {
  dailyReviewIpcHandlers,
  recordedActivityIpcHandlers,
  workSuggestionIpcHandlers,
} from "./ipc-handlers.ts";
import type { DesktopIpcHandler } from "./ipc-handlers.ts";
import { MainWindow } from "./main-window.ts";

class DesktopIpcError extends Data.TaggedError("desktop/IpcError") {
  override readonly message = "Desktop request failed.";
}

interface InvokeEvent {
  readonly sender: {
    readonly id: number;
  };
}

/** Electron registration with only the event fields application handlers consume. */
interface IpcRegistration {
  readonly handle: (
    channel: DesktopIpcOperation["channel"],
    listener: (
      event: InvokeEvent,
      ...args: ReadonlyArray<Schema.Json | undefined>
    ) => Promise<Schema.Json>
  ) => void;
  readonly removeHandler: (channel: DesktopIpcOperation["channel"]) => void;
}

/** Registers desktop IPC for the lifetime of the layer's scope. */
export const desktopIpcLayer = (registration: IpcRegistration) =>
  Layer.effectDiscard(
    Effect.gen(function* () {
      const window = yield* MainWindow;
      const run = yield* FiberSet.makeRuntimePromise();

      const handlers = {
        ...(yield* recordedActivityIpcHandlers),
        ...(yield* workSuggestionIpcHandlers),
        ...(yield* dailyReviewIpcHandlers),
      } satisfies Record<DesktopIpcOperation["channel"], DesktopIpcHandler>;

      for (const [channel, handler] of Record.toEntries(handlers)) {
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            registration.handle(channel, async (event, ...args) => {
              if (!window.isTrustedSender(event.sender.id)) {
                throw new Error(
                  "Desktop IPC is only available to the main window."
                );
              }

              const operation = handler.handle(...args);

              return await run(
                (handler.lifetime === "process"
                  ? operation
                  : window.withRenderer(operation)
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
