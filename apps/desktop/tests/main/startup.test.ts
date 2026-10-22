import * as NodeServices from "@effect/platform-node/NodeServices";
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
import { app, powerMonitor } from "electron";
import { vi } from "vite-plus/test";

import { DesktopLayer } from "../../src/main/composition.ts";
import { desktopLifecycle } from "../../src/main/lifecycle.ts";
import { RecordingEngine } from "../../src/main/recorder/recording-engine.ts";
import { recordingEngineScreenpipeLayer } from "../../src/main/recorder/screenpipe/session.ts";

const controls = vi.hoisted(() => ({
  tray: vi.fn<() => void>(),
  showErrorBox: vi.fn<() => void>(),
  handle: vi.fn<() => void>(),
  removeHandler: vi.fn<() => void>(),
  userData: "",
}));

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();
  const { EventEmitter } = await import("node:events");

  return {
    ...electron,
    // oxlint-disable-next-line unicorn/prefer-event-target -- Model Electron's App interface.
    app: Object.assign(new EventEmitter(), electron.app, {
      isPackaged: false,
      getPath: () => controls.userData,
      getAppPath: () => "/test",
    }),
    dialog: { ...electron.dialog, showErrorBox: controls.showErrorBox },
    // oxlint-disable-next-line unicorn/prefer-event-target -- Model Electron's IpcMain interface.
    ipcMain: Object.assign(new EventEmitter(), electron.ipcMain, {
      handle: controls.handle,
      removeHandler: controls.removeHandler,
    }),
    // oxlint-disable-next-line typescript/no-extraneous-class -- Stand in for Electron's Menu class.
    Menu: Object.assign(class {}, electron.Menu, {
      buildFromTemplate: () => null,
      setApplicationMenu: () => {},
    }),
    // oxlint-disable-next-line unicorn/prefer-event-target -- Model Electron's power-monitor interface.
    powerMonitor: Object.assign(new EventEmitter(), electron.powerMonitor, {
      getSystemIdleState: () => "active",
    }),
  };
});

// A login launch keeps the dashboard closed, so startup is only tray, IPC and capture.
vi.mock(import("../../src/main/login-item.ts"), async (importOriginal) => ({
  ...(await importOriginal()),
  isOpenedAtLogin: () => true,
}));

vi.mock(import("../../src/main/tray.ts"), async () => {
  const { Effect: Fx, Layer: FxLayer } = await import("effect");

  return {
    TrayLayer: FxLayer.effectDiscard(
      Fx.sync(() => {
        controls.tray();
      })
    ),
  };
});

vi.mock(import("../../src/main/recorder/screenpipe/session.ts"), () => ({
  recordingEngineScreenpipeLayer:
    vi.fn<typeof recordingEngineScreenpipeLayer>(),
}));

it.live(
  "installs controls and IPC before capture acquisition and releases them on quit",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      controls.userData = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(
        path.join(controls.userData, "recorder-preferences.json"),
        JSON.stringify({ captureEnabled: true })
      );
      const entered = yield* Deferred.make<boolean>();
      let isTrayInstalled = false;
      let hasCleanedUp = false;
      controls.tray.mockImplementation(() => {
        isTrayInstalled = true;
      });
      vi.mocked(recordingEngineScreenpipeLayer).mockReturnValue(
        Layer.succeed(RecordingEngine, {
          open: Effect.gen(function* () {
            expect(isTrayInstalled).toBe(true);
            expect(controls.handle.mock.calls.length).toBeGreaterThan(0);
            expect(powerMonitor.listenerCount("suspend")).toBe(1);
            expect(app.listenerCount("second-instance")).toBe(1);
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

      const running = yield* desktopLifecycle.pipe(
        Effect.provide(
          DesktopLayer.pipe(
            Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({})))
          )
        ),
        Effect.forkScoped
      );

      yield* Deferred.await(entered).pipe(
        Effect.raceFirst(Fiber.join(running))
      );
      expect(controls.showErrorBox).not.toHaveBeenCalled();
      yield* Fiber.interrupt(running);
      expect(hasCleanedUp).toBe(true);
      expect(powerMonitor.listenerCount("suspend")).toBe(0);
      expect(controls.removeHandler).toHaveBeenCalledTimes(
        controls.handle.mock.calls.length
      );

      for (const name of ["second-instance", "activate", "window-all-closed"]) {
        expect(app.listenerCount(name)).toBe(0);
      }
    }).pipe(Effect.provide(NodeServices.layer), Effect.scoped)
);
