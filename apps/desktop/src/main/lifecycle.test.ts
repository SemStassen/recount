import { describe, expect, it } from "@effect/vitest";
import { Effect, Fiber, Layer } from "effect";
import { app, dialog } from "electron";
import { vi } from "vite-plus/test";

import { mainWindowStubLayer } from "../../tests/services/main-window.ts";
import { RecorderSpy } from "../../tests/services/recorder.ts";
import { desktopLifecycle } from "./lifecycle.ts";

const menus = vi.hoisted(() => {
  const templates: Array<
    ReadonlyArray<Electron.MenuItemConstructorOptions | Electron.MenuItem>
  > = [];

  return { templates };
});

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();
  const { EventEmitter } = await import("node:events");

  return {
    ...electron,
    // oxlint-disable-next-line unicorn/prefer-event-target -- Electron App uses the EventEmitter API.
    app: Object.assign(new EventEmitter(), electron.app, {
      getLoginItemSettings: () => ({ wasOpenedAtLogin: false }),
      quit: vi.fn<() => void>(),
    }),
    dialog: {
      ...electron.dialog,
      showErrorBox: vi.fn<typeof dialog.showErrorBox>(),
    },
    // oxlint-disable-next-line typescript/no-extraneous-class -- Stand in for Electron's Menu class.
    Menu: Object.assign(class {}, electron.Menu, {
      buildFromTemplate: (
        template: Array<Electron.MenuItemConstructorOptions | Electron.MenuItem>
      ) => {
        menus.templates.push(template);

        return null;
      },
      setApplicationMenu: () => {},
    }),
  };
});

describe("desktop lifecycle", () => {
  it("opens the dashboard on demand, keeps Cmd+Q for the dashboard, and releases listeners", async () => {
    const open = vi
      .fn<() => Effect.Effect<void>>()
      .mockReturnValue(Effect.void);

    const testLayer = Layer.merge(
      mainWindowStubLayer({
        openOrFocus: Effect.suspend(open),
      }),
      RecorderSpy.layer({ run: Effect.never })
    );

    const running = Effect.runFork(
      desktopLifecycle.pipe(Effect.provide(testLayer))
    );

    try {
      await vi.waitFor(() => {
        expect(open).toHaveBeenCalledOnce();
      });
      app.emit("second-instance");
      app.emit("activate");
      await vi.waitFor(() => {
        expect(open).toHaveBeenCalledTimes(3);
      });

      const submenu = menus.templates[0]?.[0]?.submenu;

      const quitDashboard = Array.isArray(submenu)
        ? submenu.find((item) => item.label === "Quit Dashboard")
        : undefined;

      expect(quitDashboard?.accelerator).toBe("CommandOrControl+Q");
      // Cmd+Q closes the dashboard window rather than quitting the app.
      expect(quitDashboard?.role).toBeUndefined();
      expect(vi.spyOn(app, "quit")).toHaveBeenCalledTimes(0);

      open.mockReturnValueOnce(Effect.die(new Error("load failed")));
      app.emit("activate");
      await vi.waitFor(() => {
        expect(vi.spyOn(app, "quit")).toHaveBeenCalledOnce();
        expect(vi.spyOn(dialog, "showErrorBox")).toHaveBeenCalledOnce();
      });
    } finally {
      await Effect.runPromise(Fiber.interrupt(running));
    }

    for (const name of ["second-instance", "activate", "window-all-closed"]) {
      expect(app.listenerCount(name)).toBe(0);
    }

    app.removeAllListeners();
    vi.clearAllMocks();
  });
});
