import { Effect, FiberSet, Layer } from "effect";
import { Notification } from "electron";

import { ReviewNotifier } from "./review-reminder.ts";

export const ReviewNotifierElectronLayer = Layer.effect(
  ReviewNotifier,
  Effect.gen(function* () {
    const run = yield* FiberSet.makeRuntime();
    // Electron stops delivering clicks for notifications nothing references.
    const shown = new Set<Notification>();

    return ReviewNotifier.of({
      show: ({ title, body }, onClick) =>
        Effect.sync(() => {
          if (!Notification.isSupported()) {
            return;
          }

          const notification = new Notification({ title, body });
          shown.add(notification);
          notification.once("click", () => {
            shown.delete(notification);
            run(onClick);
          });
          notification.once("close", () => {
            shown.delete(notification);
          });
          notification.show();
        }),
    });
  })
);
