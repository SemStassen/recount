import * as NodePath from "@effect/platform-node/NodePath";
import { assert, describe, expect, it } from "@effect/vitest";
import type { Context } from "effect";
import { Cause, Deferred, Effect, Exit, Fiber, Layer } from "effect";
import type { Protocol, WebContents } from "electron";
import { afterEach, vi } from "vite-plus/test";

import { bundledRendererOrigin } from "../../src/application/main/bundled-renderer.ts";
import { MainWindow } from "../../src/application/main/main-window.ts";

const mocks = vi.hoisted(() => ({
  app: { isPackaged: false },
  handleProtocol: vi.fn<Protocol["handle"]>(),
  unhandleProtocol: vi.fn<Protocol["unhandle"]>(),
  openExternal: vi.fn<(url: string) => Promise<void>>().mockResolvedValue(),
  window: {
    once: vi.fn<(event: string, listener: () => void) => void>(),
    destroy: vi.fn<() => void>(),
    isDestroyed: () => false,
    loadURL: vi.fn<(url: string) => Promise<void>>().mockResolvedValue(),
    loadFile: vi.fn<(path: string) => Promise<void>>().mockResolvedValue(),
    webContents: {
      id: 1,
      once: vi.fn<(event: string, listener: () => void) => void>(),
      removeListener: vi.fn<WebContents["removeListener"]>(),
      on: vi.fn<
        (
          event: string,
          listener: (
            event: {
              preventDefault: () => void;
              isMainFrame?: boolean;
              isSameDocument?: boolean;
            },
            url: string,
            isInPlace?: boolean,
            isMainFrame?: boolean
          ) => void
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
  protocol: { handle: mocks.handleProtocol, unhandle: mocks.unhandleProtocol },
  // oxlint-disable-next-line eslint/prefer-arrow-callback -- BrowserWindow is called with new, so its mock must be constructable.
  BrowserWindow: vi.fn<() => typeof mocks.window>(function BrowserWindow() {
    return mocks.window;
  }),
}));

const withWindow = async (
  check: (window: Context.Service.Shape<typeof MainWindow>) => Promise<void>
) => {
  await Effect.runPromise(
    Effect.gen(function* () {
      const window = yield* MainWindow;
      yield* window.openOrFocus;
      yield* Effect.promise(async () => {
        await check(window);
      });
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
      const navigate = mocks.window.webContents.on.mock.calls.find(
        ([event]) => event === "will-navigate"
      )?.[1];

      const preventDefault = vi.fn<() => void>();

      expect(navigate).toBeDefined();

      for (let reload = 0; reload < 3; reload += 1) {
        navigate?.(
          { preventDefault },
          "http://localhost:3001/workspace/settings/recorded-activity"
        );
      }

      navigate?.({ preventDefault }, "http://localhost:3001/another-route");
      expect(preventDefault).toHaveBeenCalledTimes(0);
      expect(mocks.openExternal).toHaveBeenCalledTimes(0);

      navigate?.({ preventDefault }, "https://example.com/docs");
      navigate?.({ preventDefault }, "http://localhost:3002/");
      navigate?.({ preventDefault }, "file:///bin/sh");
      expect(preventDefault).toHaveBeenCalledTimes(3);

      await vi.waitFor(() => {
        expect(mocks.openExternal.mock.calls).toStrictEqual([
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
      const navigate = mocks.window.webContents.on.mock.calls.find(
        ([event]) => event === "will-navigate"
      )?.[1];

      const preventDefault = vi.fn<() => void>();

      expect(navigate).toBeDefined();
      expect(mocks.window.loadURL).toHaveBeenCalledExactlyOnceWith(
        bundledRendererOrigin
      );
      expect(mocks.window.loadFile).toHaveBeenCalledTimes(0);
      expect(mocks.handleProtocol).toHaveBeenCalledOnce();
      expect(mocks.unhandleProtocol).not.toHaveBeenCalled();

      navigate?.({ preventDefault }, "http://localhost:3001/");
      expect(preventDefault).toHaveBeenCalledOnce();

      await vi.waitFor(() => {
        expect(mocks.openExternal.mock.calls).toStrictEqual([
          ["http://localhost:3001/"],
        ]);
      });
    });

    expect(mocks.unhandleProtocol).toHaveBeenCalledExactlyOnceWith("https");
  });

  it("ends requests on main-document navigation and renderer loss", async () => {
    await withWindow(async (window) => {
      const entered = Deferred.makeUnsafe<boolean>();

      const request = Effect.runFork(
        window.withRenderer(
          Deferred.succeed(entered, true).pipe(Effect.andThen(Effect.never))
        )
      );

      await Effect.runPromise(Deferred.await(entered));

      const navigation = mocks.window.webContents.on.mock.calls.find(
        ([event]) => event === "did-start-navigation"
      )?.[1];

      assert.ok(navigation);
      navigation(
        { preventDefault: () => {}, isMainFrame: true, isSameDocument: false },
        "https://example.com/"
      );
      const exit = await Effect.runPromise(Fiber.await(request));
      expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(
        true
      );

      const departing = await Effect.runPromiseExit(
        window.withRenderer(Effect.succeed("departing"))
      );

      expect(
        Exit.isFailure(departing) && Cause.hasInterruptsOnly(departing.cause)
      ).toBe(true);

      const committed = mocks.window.webContents.on.mock.calls.find(
        ([event]) => event === "did-navigate"
      )?.[1];

      assert.ok(committed);
      committed({ preventDefault: () => {} }, "https://example.com/");
      await expect(
        Effect.runPromise(window.withRenderer(Effect.succeed("replacement")))
      ).resolves.toBe("replacement");

      const lost = mocks.window.webContents.on.mock.calls.find(
        ([event]) => event === "render-process-gone"
      )?.[1];

      assert.ok(lost);
      lost({ preventDefault: () => {} }, "");

      const stopped = mocks.window.webContents.on.mock.calls.find(
        ([event]) => event === "did-stop-loading"
      )?.[1];

      assert.ok(stopped);
      stopped({ preventDefault: () => {} }, "");

      const unavailable = await Effect.runPromiseExit(
        window.withRenderer(Effect.succeed("stale"))
      );

      expect(
        Exit.isFailure(unavailable) &&
          Cause.hasInterruptsOnly(unavailable.cause)
      ).toBe(true);
    });
  });

  it("restores requests after a navigation stops without committing", async () => {
    await withWindow(async (window) => {
      const navigation = mocks.window.webContents.on.mock.calls.find(
        ([event]) => event === "did-start-navigation"
      )?.[1];

      const stopped = mocks.window.webContents.on.mock.calls.find(
        ([event]) => event === "did-stop-loading"
      )?.[1];

      assert.ok(navigation);
      assert.ok(stopped);
      const delayed = window.withRenderer(Effect.succeed("departing"));
      navigation(
        { preventDefault: () => {}, isMainFrame: true, isSameDocument: false },
        "https://example.com/"
      );
      stopped({ preventDefault: () => {} }, "");
      const stale = await Effect.runPromiseExit(delayed);
      expect(
        Exit.isFailure(stale) && Cause.hasInterruptsOnly(stale.cause)
      ).toBe(true);
      await expect(
        Effect.runPromise(window.withRenderer(Effect.succeed("surviving")))
      ).resolves.toBe("surviving");
    });
  });
});
