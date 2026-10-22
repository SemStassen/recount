import { expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { powerMonitor } from "electron";
import { vi } from "vite-plus/test";

import { RecorderSpy } from "../../../tests/services/recorder.ts";
import { RecorderPowerEventsLayer } from "./power-events.ts";

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();
  const { EventEmitter } = await import("node:events");

  return {
    ...electron,
    // oxlint-disable-next-line unicorn/prefer-event-target -- Electron exposes an EventEmitter.
    powerMonitor: Object.assign(new EventEmitter(), electron.powerMonitor, {
      getSystemIdleState: () => "locked",
    }),
  };
});

it.live("forwards power events and releases listeners", () =>
  Effect.gen(function* () {
    const events: Array<string> = [];

    const names = [
      "suspend",
      "lock-screen",
      "resume",
      "unlock-screen",
    ] as const;

    yield* Effect.scoped(
      Effect.gen(function* () {
        yield* RecorderPowerEventsLayer.pipe(
          Layer.provide(
            RecorderSpy.layer({
              handlePowerEvent: (event) =>
                Effect.sync(() => {
                  events.push(event);
                }),
            })
          ),
          Layer.build
        );

        for (const event of names) {
          powerMonitor.emit(event);
        }

        yield* Effect.tryPromise(async () => {
          await vi.waitFor(() => {
            expect(events).toStrictEqual(["lock-screen", ...names]);
          });
        });
      })
    );

    for (const event of names) {
      expect(powerMonitor.listenerCount(event)).toBe(0);
    }
  })
);
