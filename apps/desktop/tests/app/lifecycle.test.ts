import { assert, describe, it } from "@effect/vitest";
import { Deferred, Effect, Fiber, Layer } from "effect";
import { app, dialog } from "electron";
import { vi } from "vite-plus/test";

import { DesktopIpc } from "../../src/app/ipc.ts";
import { dashboardLifecycle } from "../../src/app/lifecycle.ts";
import { MainWindow } from "../../src/app/main-window.ts";

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();
  const { EventEmitter } = await import("node:events");

  return {
    ...electron,
    // oxlint-disable-next-line unicorn/prefer-event-target -- Electron App uses the EventEmitter API.
    app: Object.assign(new EventEmitter(), electron.app, {
      whenReady: vi.fn<() => Promise<void>>().mockResolvedValue(),
      quit: vi.fn<() => void>(),
      exit: vi.fn<() => void>(),
    }),
    dialog: {
      ...electron.dialog,
      showErrorBox: vi.fn<typeof dialog.showErrorBox>(),
    },
  };
});

describe("desktop application lifecycle", () => {
  it("handles reopening failures and blocks repeated quits until cleanup finishes", async () => {
    const released = Deferred.makeUnsafe<boolean>();
    const unregister = vi.fn<() => void>();

    const open = vi
      .fn<() => Effect.Effect<void>>()
      .mockReturnValue(Effect.never);

    const testLayer = Layer.mergeAll(
      Layer.succeed(MainWindow, {
        open: Effect.suspend(open),
        hasWindow: Effect.succeed(false),
        isTrustedSender: () => Effect.succeed(true),
      }),
      Layer.succeed(DesktopIpc, {
        stop: Effect.sync(unregister).pipe(
          Effect.andThen(Deferred.await(released)),
          Effect.asVoid
        ),
      })
    );

    vi.stubEnv("SCREENPIPE_AUTOSTART", "0");

    const running = Effect.runFork(
      dashboardLifecycle.pipe(Effect.scoped, Effect.provide(testLayer))
    );

    try {
      await vi.waitFor(() => {
        assert.strictEqual(open.mock.calls.length, 1);
      });
      open.mockReturnValueOnce(Effect.die(new Error("load failed")));
      app.emit("activate");
      await vi.waitFor(() => {
        assert.strictEqual(vi.spyOn(app, "quit").mock.calls.length, 1);
        assert.strictEqual(
          vi.spyOn(dialog, "showErrorBox").mock.calls.length,
          1
        );
      });

      const preventDefault = vi.fn<() => void>();
      app.emit("before-quit", { preventDefault });
      app.emit("before-quit", { preventDefault });
      assert.strictEqual(preventDefault.mock.calls.length, 2);
      assert.strictEqual(unregister.mock.calls.length, 1);
      assert.strictEqual(vi.spyOn(app, "exit").mock.calls.length, 0);
      app.emit("activate");
      assert.strictEqual(open.mock.calls.length, 2);

      await Effect.runPromise(Deferred.succeed(released, true));
      await vi.waitFor(() => {
        assert.strictEqual(app.listenerCount("before-quit"), 0);
        assert.strictEqual(
          vi.spyOn(dialog, "showErrorBox").mock.calls.length,
          1
        );
        assert.strictEqual(unregister.mock.calls.length, 1);
      });
    } finally {
      await Effect.runPromise(Deferred.succeed(released, true));
      await Effect.runPromise(Fiber.interrupt(running));
      app.removeAllListeners();
      vi.unstubAllEnvs();
      vi.clearAllMocks();
    }
  });
});
