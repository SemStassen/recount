import { assert, describe, it } from "@effect/vitest";
import { Effect, Fiber, Layer } from "effect";
import { app, dialog } from "electron";
import { vi } from "vite-plus/test";

import { desktopLifecycle } from "./lifecycle.ts";
import { MainWindow } from "./main-window.ts";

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
  it("handles reopening failures and releases listeners on quit", async () => {
    const open = vi
      .fn<() => Effect.Effect<void>>()
      .mockReturnValue(Effect.never);

    const testLayer = Layer.succeed(MainWindow, {
      openOrFocus: Effect.suspend(open),
      isTrustedSender: () => true,
    });

    vi.stubEnv("SCREENPIPE_AUTOSTART", "0");

    const running = Effect.runFork(
      desktopLifecycle.pipe(Effect.scoped, Effect.provide(testLayer))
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
      await vi.waitFor(() => {
        assert.strictEqual(app.listenerCount("before-quit"), 0);
        assert.strictEqual(app.listenerCount("window-all-closed"), 0);
        assert.strictEqual(app.listenerCount("activate"), 0);
      });
      app.emit("before-quit", { preventDefault });
      assert.strictEqual(preventDefault.mock.calls.length, 1);
      assert.strictEqual(vi.spyOn(app, "exit").mock.calls.length, 0);
      app.emit("activate");
      assert.strictEqual(open.mock.calls.length, 2);
      assert.strictEqual(vi.spyOn(dialog, "showErrorBox").mock.calls.length, 1);
    } finally {
      await Effect.runPromise(Fiber.interrupt(running));
      app.removeAllListeners();
      vi.unstubAllEnvs();
      vi.clearAllMocks();
    }
  });
});
