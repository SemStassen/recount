import { assert, describe, it } from "@effect/vitest";
import { ScreenObservationHistoryUnavailableError } from "@recount/interface/platform";
import { Context, Effect, Exit, Layer, Scope } from "effect";
import { ipcMain } from "electron";
import { expect, vi } from "vite-plus/test";

import { desktopIpc } from "../../src/app/ipc-contract.ts";
import { DesktopIpc } from "../../src/app/ipc.ts";
import { MainWindow } from "../../src/app/main-window.ts";
import {
  TrackerConnection,
  TrackerTransportError,
} from "../../src/connection/client.ts";
import type { TrackerConnectionShape } from "../../src/connection/client.ts";

const pausedStatus = {
  capturePreference: "paused",
  authorization: "signedOut",
  collector: "stopped",
  historyAvailability: "unauthorized",
} as const;

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();
  return {
    ...electron,
    ipcMain: {
      ...electron.ipcMain,
      handle: vi.fn<typeof ipcMain.handle>(),
      removeHandler: vi.fn<typeof ipcMain.removeHandler>(),
    },
  };
});

const makeTracker = () =>
  ({
    getStatus: vi.fn<TrackerConnectionShape["getStatus"]>(
      (): Effect.Effect<typeof pausedStatus, TrackerTransportError> =>
        Effect.succeed(pausedStatus)
    ),
    setCapturePreference: vi.fn<TrackerConnectionShape["setCapturePreference"]>(
      (_payload: { preference: "enabled" | "paused" }) =>
        Effect.succeed(pausedStatus)
    ),
    updateAuthorization: () => Effect.succeed(pausedStatus),
    retryCollector: () => Effect.succeed(pausedStatus),
    getActivitySummary: vi.fn<TrackerConnectionShape["getActivitySummary"]>(
      (_payload: { query: { start?: string; end?: string } }) =>
        Effect.succeed({ apps: [] })
    ),
    shutdown: () => Effect.void,
  }) satisfies TrackerConnectionShape;

const dependencies = (tracker: TrackerConnectionShape) =>
  Layer.merge(
    Layer.succeed(TrackerConnection, tracker),
    Layer.succeed(MainWindow, {
      open: Effect.void,
      hasWindow: Effect.succeed(true),
      isTrustedSender: (id) => Effect.succeed(id === 1),
    })
  );

describe("desktop IPC", () => {
  it.effect("unregisters acquired handlers if layer construction fails", () =>
    Effect.gen(function* () {
      const failure = new Error("registration failed");
      vi.spyOn(ipcMain, "handle")
        .mockImplementationOnce(() => {})
        .mockImplementationOnce(() => {
          throw failure;
        });
      try {
        const result = yield* Effect.scoped(
          Layer.build(
            DesktopIpc.layer.pipe(Layer.provide(dependencies(makeTracker())))
          )
        ).pipe(Effect.exit);
        assert.strictEqual(result._tag, "Failure");
        assert.deepStrictEqual(vi.spyOn(ipcMain, "removeHandler").mock.calls, [
          [desktopIpc.screenObservation.getActivitySummary],
        ]);
      } finally {
        vi.clearAllMocks();
      }
    })
  );

  it("validates callers and payloads, proxies requests, and unregisters handlers", async () => {
    const tracker = makeTracker();
    const scope = Scope.makeUnsafe();
    const context = await Effect.runPromise(
      Layer.buildWithScope(
        DesktopIpc.layer.pipe(Layer.provide(dependencies(tracker))),
        scope
      )
    );
    const ipc = Context.get(context, DesktopIpc);
    const { calls } = vi.spyOn(ipcMain, "handle").mock;
    const status = calls.find(
      ([channel]) => channel === desktopIpc.screenObservation.getStatus
    )?.[1];
    const setPreference = calls.find(
      ([channel]) =>
        channel === desktopIpc.screenObservation.setCapturePreference
    )?.[1];
    const getActivitySummary = calls.find(
      ([channel]) => channel === desktopIpc.screenObservation.getActivitySummary
    )?.[1];
    assert.ok(status);
    assert.ok(setPreference);
    assert.ok(getActivitySummary);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The handler only reads sender.id.
    const trusted = { sender: { id: 1 } } as Electron.IpcMainInvokeEvent;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The handler only reads sender.id.
    const untrusted = { sender: { id: 2 } } as Electron.IpcMainInvokeEvent;
    try {
      await expect(status(untrusted)).rejects.toThrow("main window");
      await expect(setPreference(untrusted, "enabled")).rejects.toThrow(
        "main window"
      );
      await expect(setPreference(trusted, "sometimes")).rejects.toThrow(
        'Expected "enabled" | "paused"'
      );
      await expect(getActivitySummary(trusted, { start: 3 })).rejects.toThrow(
        "string"
      );
      assert.deepStrictEqual(await status(trusted), {
        ok: true,
        value: pausedStatus,
      });
      await setPreference(trusted, "enabled");
      assert.deepStrictEqual(tracker.setCapturePreference.mock.calls.at(-1), [
        {
          preference: "enabled",
        },
      ]);
      await getActivitySummary(trusted, {
        start: "2026-06-09T12:00:00Z",
      });
      assert.deepStrictEqual(tracker.getActivitySummary.mock.calls.at(-1), [
        {
          query: { start: "2026-06-09T12:00:00Z" },
        },
      ]);
      tracker.getActivitySummary.mockReturnValueOnce(
        Effect.fail(
          new ScreenObservationHistoryUnavailableError({
            reason: "collectorFailed",
          })
        )
      );
      const historyFailure: unknown = structuredClone(
        await getActivitySummary(trusted, {})
      );
      assert.deepStrictEqual(historyFailure, {
        ok: false,
        error: {
          _tag: "platform/ScreenObservationHistoryUnavailableError",
          reason: "collectorFailed",
        },
      });
      tracker.getStatus.mockReturnValueOnce(
        Effect.fail(new TrackerTransportError({ cause: "disconnected" }))
      );
      assert.deepStrictEqual(await status(trusted), {
        ok: false,
        error: { _tag: "platform/ScreenObservationFailedError" },
      });
    } finally {
      await Effect.runPromise(ipc.stop);
      await Effect.runPromise(Scope.close(scope, Exit.void));
      assert.deepStrictEqual(
        vi
          .spyOn(ipcMain, "removeHandler")
          .mock.calls.map(([channel]) => channel),
        Object.values(desktopIpc.screenObservation)
      );
      vi.clearAllMocks();
    }
  });
});
