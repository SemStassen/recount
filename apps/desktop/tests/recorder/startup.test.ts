import { NodeServices } from "@effect/platform-node";
import { expect, it } from "@effect/vitest";
import {
  ConfigProvider,
  Deferred,
  Effect,
  Fiber,
  FileSystem,
  Layer,
  Path,
} from "effect";
import { powerMonitor } from "electron";
import { vi } from "vite-plus/test";

import { CollectorSessionSource } from "../../src/recorder/collector-session.ts";
import { collectorSessionSourceScreenpipeLayer } from "../../src/recorder/screenpipe/session.ts";
import { startRecorder } from "../../src/recorder/start.ts";

const controls = vi.hoisted(() => ({
  tray: vi.fn<() => void>(),
  rpc: vi.fn<() => void>(),
}));

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();
  const { EventEmitter } = await import("node:events");

  return {
    ...electron,
    app: {
      ...electron.app,
      getPath: () => "/unused",
      getAppPath: () => "/test",
      whenReady: vi.fn<() => Promise<void>>().mockResolvedValue(),
    },
    // oxlint-disable-next-line unicorn/prefer-event-target -- Model Electron's power-monitor interface.
    powerMonitor: Object.assign(new EventEmitter(), electron.powerMonitor, {
      getSystemIdleState: () => "active",
    }),
  };
});

vi.mock(import("../../src/recorder/tray.ts"), async () => {
  const { Effect: Fx, Layer: FxLayer } = await import("effect");

  return {
    RecorderTrayLayer: FxLayer.effectDiscard(
      Fx.sync(() => {
        controls.tray();
      })
    ),
  };
});

vi.mock(import("../../src/recorder/rpc/server.ts"), async () => {
  const { Effect: Fx, Layer: FxLayer } = await import("effect");

  return {
    RecorderServerLayer: () =>
      FxLayer.effectDiscard(
        Fx.sync(() => {
          controls.rpc();
        })
      ),
  };
});

vi.mock(import("../../src/recorder/screenpipe/session.ts"), () => ({
  collectorSessionSourceScreenpipeLayer:
    vi.fn<typeof collectorSessionSourceScreenpipeLayer>(),
}));

it.live(
  "installs recorder controls before capture acquisition and cancels startup on quit",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(
        path.join(directory, "recorder-preferences.json"),
        JSON.stringify({ captureEnabled: true })
      );
      const entered = yield* Deferred.make<boolean>();
      const stopping = yield* Deferred.make<boolean>();
      let isTrayInstalled = false;
      let isRpcInstalled = false;
      let hasCleanedUp = false;
      controls.tray.mockImplementation(() => {
        isTrayInstalled = true;
      });
      controls.rpc.mockImplementation(() => {
        isRpcInstalled = true;
      });
      vi.mocked(collectorSessionSourceScreenpipeLayer).mockReturnValue(
        Layer.succeed(CollectorSessionSource, {
          open: (access) =>
            Effect.gen(function* () {
              expect(access).toBe("check");
              expect(isTrayInstalled).toBe(true);
              expect(isRpcInstalled).toBe(true);
              expect(powerMonitor.listenerCount("suspend")).toBe(1);
              yield* Effect.addFinalizer(() =>
                Effect.sync(() => {
                  hasCleanedUp = true;
                })
              );
              yield* Deferred.succeed(entered, true);

              return yield* Effect.never;
            }),
        })
      );

      const running = yield* startRecorder(stopping).pipe(
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({ RECOUNT_DESKTOP_DATA_DIR: directory })
          )
        ),
        Effect.forkScoped
      );

      yield* Deferred.await(entered).pipe(
        Effect.raceFirst(Fiber.join(running))
      );
      yield* Deferred.succeed(stopping, true);
      yield* Fiber.join(running);
      expect(hasCleanedUp).toBe(true);
      expect(powerMonitor.listenerCount("suspend")).toBe(0);
    }).pipe(Effect.provide(NodeServices.layer), Effect.scoped)
);
