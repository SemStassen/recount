import { assert, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { powerMonitor } from "electron";
import { vi } from "vite-plus/test";

import { RecorderPowerEventsLayer } from "./power-events.ts";
import { Recorder } from "./recorder.ts";

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();
  const { EventEmitter } = await import("node:events");

  return {
    ...electron,
    // oxlint-disable-next-line unicorn/prefer-event-target -- Electron exposes an EventEmitter.
    powerMonitor: Object.assign(new EventEmitter(), electron.powerMonitor),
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
            Layer.succeed(Recorder, {
              handlePowerEvent: (event) =>
                Effect.sync(() => {
                  events.push(event);
                }),
              getCaptureStatus: Effect.die("unused"),
              setCaptureEnabled: () => Effect.die("unused"),

              retryCapture: Effect.die("unused"),
              getRecordedActivitySummary: () => Effect.die("unused"),
              getRecordedActivityEvidence: () => Effect.die("unused"),
              shutdown: Effect.void,
            })
          ),
          Layer.build
        );

        for (const event of names) {
          powerMonitor.emit(event);
        }

        yield* Effect.tryPromise(async () => {
          await vi.waitFor(() => {
            assert.deepStrictEqual(events, [...names]);
          });
        });
      })
    );

    for (const event of names) {
      assert.strictEqual(powerMonitor.listenerCount(event), 0);
    }
  })
);
