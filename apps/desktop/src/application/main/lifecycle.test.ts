import { describe, expect, it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { app, dialog } from "electron";
import { vi } from "vite-plus/test";

import { mainWindowStubLayer } from "../../../tests/services/main-window.ts";
import { applicationLifecycle } from "./lifecycle.ts";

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

describe("application runtime lifecycle", () => {
  it("handles reopening failures and releases listeners on quit", async () => {
    const open = vi
      .fn<() => Effect.Effect<void>>()
      .mockReturnValue(Effect.never);

    const testLayer = mainWindowStubLayer({
      openOrFocus: Effect.suspend(open),
    });

    const running = Effect.runFork(
      applicationLifecycle.pipe(Effect.scoped, Effect.provide(testLayer))
    );

    try {
      await vi.waitFor(() => {
        expect(open).toHaveBeenCalledOnce();
      });
      open.mockReturnValueOnce(Effect.die(new Error("load failed")));
      app.emit("activate");
      await vi.waitFor(() => {
        expect(vi.spyOn(app, "quit")).toHaveBeenCalledOnce();
        expect(vi.spyOn(dialog, "showErrorBox")).toHaveBeenCalledOnce();
      });

      const preventDefault = vi.fn<() => void>();
      app.emit("before-quit", { preventDefault });
      await vi.waitFor(() => {
        expect(app.listenerCount("before-quit")).toBe(0);
        expect(app.listenerCount("window-all-closed")).toBe(0);
        expect(app.listenerCount("activate")).toBe(0);
      });
      app.emit("before-quit", { preventDefault });
      expect(preventDefault).toHaveBeenCalledOnce();
      expect(vi.spyOn(app, "exit")).toHaveBeenCalledTimes(0);
      app.emit("activate");
      expect(open).toHaveBeenCalledTimes(2);
      expect(vi.spyOn(dialog, "showErrorBox")).toHaveBeenCalledOnce();
    } finally {
      await Effect.runPromise(Fiber.interrupt(running));
      app.removeAllListeners();
      vi.unstubAllEnvs();
      vi.clearAllMocks();
    }
  });
});
