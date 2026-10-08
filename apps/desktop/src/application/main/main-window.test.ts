import { NodePath } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import type { WebContents } from "electron";
import { afterEach, vi } from "vite-plus/test";

import { MainWindow } from "./main-window.ts";

const mocks = vi.hoisted(() => ({
  app: { isPackaged: false },
  openExternal: vi.fn<(url: string) => Promise<void>>().mockResolvedValue(),
  window: {
    once: vi.fn<(event: string, listener: () => void) => void>(),
    destroy: vi.fn<() => void>(),
    isDestroyed: () => false,
    loadURL: vi.fn<(url: string) => Promise<void>>().mockResolvedValue(),
    loadFile: vi.fn<(path: string) => Promise<void>>().mockResolvedValue(),
    webContents: {
      id: 1,
      on: vi.fn<
        (
          event: "will-navigate",
          listener: (event: { preventDefault: () => void }, url: string) => void
        ) => void
      >(),
      setWindowOpenHandler: vi.fn<WebContents["setWindowOpenHandler"]>(),
      session: {
        setPermissionRequestHandler:
          vi.fn<WebContents["session"]["setPermissionRequestHandler"]>(),
        setPermissionCheckHandler:
          vi.fn<WebContents["session"]["setPermissionCheckHandler"]>(),
      },
    },
  },
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- This partial mock models only the Electron APIs used by MainWindow.
vi.mock("electron", () => ({
  app: mocks.app,
  shell: { openExternal: mocks.openExternal },
  // oxlint-disable-next-line eslint/prefer-arrow-callback -- BrowserWindow is called with new, so its mock must be constructable.
  BrowserWindow: vi.fn<() => typeof mocks.window>(function BrowserWindow() {
    return mocks.window;
  }),
}));

const withWindow = async (check: () => Promise<void>) => {
  await Effect.runPromise(
    Effect.gen(function* () {
      const window = yield* MainWindow;
      yield* window.openOrFocus;
      yield* Effect.promise(check);
    }).pipe(
      Effect.provide(MainWindow.layer.pipe(Layer.provide(NodePath.layer))),
      Effect.scoped
    )
  );
};

describe(MainWindow, () => {
  afterEach(() => {
    mocks.app.isPackaged = false;
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("keeps dev reloads inside the application and blocks other origins", async () => {
    vi.stubEnv("VITE_DEV_SERVER_URL", "http://localhost:3001/");

    await withWindow(async () => {
      const navigate = mocks.window.webContents.on.mock.calls[0]?.[1];
      const preventDefault = vi.fn<() => void>();

      assert.isDefined(navigate);

      for (let reload = 0; reload < 3; reload += 1) {
        navigate?.(
          { preventDefault },
          "http://localhost:3001/workspace/settings/recorded-activity"
        );
      }

      navigate?.({ preventDefault }, "http://localhost:3001/another-route");
      assert.strictEqual(preventDefault.mock.calls.length, 0);
      assert.strictEqual(mocks.openExternal.mock.calls.length, 0);

      navigate?.({ preventDefault }, "https://example.com/docs");
      navigate?.({ preventDefault }, "http://localhost:3002/");
      navigate?.({ preventDefault }, "file:///bin/sh");
      assert.strictEqual(preventDefault.mock.calls.length, 3);

      await vi.waitFor(() => {
        assert.deepStrictEqual(mocks.openExternal.mock.calls, [
          ["https://example.com/docs"],
          ["http://localhost:3002/"],
        ]);
      });
    });
  });

  it("ignores the dev-server URL in packaged apps", async () => {
    mocks.app.isPackaged = true;
    vi.stubEnv("VITE_DEV_SERVER_URL", "http://localhost:3001/");

    await withWindow(async () => {
      const navigate = mocks.window.webContents.on.mock.calls[0]?.[1];
      const preventDefault = vi.fn<() => void>();

      assert.isDefined(navigate);
      assert.strictEqual(mocks.window.loadURL.mock.calls.length, 0);
      assert.strictEqual(mocks.window.loadFile.mock.calls.length, 1);

      navigate?.({ preventDefault }, "http://localhost:3001/");
      assert.strictEqual(preventDefault.mock.calls.length, 1);

      await vi.waitFor(() => {
        assert.deepStrictEqual(mocks.openExternal.mock.calls, [
          ["http://localhost:3001/"],
        ]);
      });
    });
  });
});
