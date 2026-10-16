import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { ConfigProvider, Effect, Fiber, Layer, Path } from "effect";
import { app } from "electron";
import { afterEach, vi } from "vite-plus/test";

import { startApplication } from "../../src/application/start.ts";
import { loadRecorder } from "../../src/load-recorder.ts";
import { prepareDesktop } from "../../src/shared/bootstrap.ts";

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();
  const { EventEmitter } = await import("node:events");
  // oxlint-disable-next-line promise/avoid-new -- Model Electron's pending readiness promise.
  const pendingReady = new Promise<void>(() => {});

  return {
    ...electron,
    // oxlint-disable-next-line unicorn/prefer-event-target -- Model Electron's EventEmitter interface.
    app: Object.assign(new EventEmitter(), electron.app, {
      setName: vi.fn<(name: string) => void>(),
      getPath: vi.fn<(name: string) => string>(() => "/test/app-data"),
      setPath: vi.fn<(name: string, path: string) => void>(),
      requestSingleInstanceLock: vi.fn<() => boolean>(() => true),
      getAppPath: () => "/test/desktop",
      whenReady: vi.fn<() => Promise<void>>().mockReturnValue(pendingReady),
      exit: vi.fn<(code?: number) => void>(),
      quit: vi.fn<() => void>(),
    }),
  };
});

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Supply only the MainWindow dependency exercised by the real lifecycle.
vi.mock("../../src/application/main/composition.ts", async () => {
  const { Effect: Fx, Layer: FxLayer } = await import("effect");

  const { MainWindow } =
    await import("../../src/application/main/main-window.ts");

  return {
    ApplicationLayer: FxLayer.succeed(MainWindow, {
      openOrFocus: Fx.void,
      isTrustedSender: () => false,
      withRenderer: (operation) => operation,
    }),
  };
});

const verifyStartup = async (role: "application" | "recorder") => {
  const beforeTerm = process.listenerCount("SIGTERM");
  const beforeInt = process.listenerCount("SIGINT");
  let isPrepared = false;

  const program = Effect.gen(function* () {
    const path = yield* Path.Path;
    expect(yield* prepareDesktop(role)).toBe(true);
    expect(vi.spyOn(app, "requestSingleInstanceLock")).toHaveBeenCalledOnce();
    expect(
      vi
        .spyOn(app, "setPath")
        .mock.calls.filter(([name]) => name === "userData")
    ).toStrictEqual([
      [
        "userData",
        path.join(
          "/test/app-data",
          role === "application" ? "Recount Application" : "Recount Recorder"
        ),
      ],
    ]);
    expect(vi.spyOn(app, "whenReady")).toHaveBeenCalledTimes(0);
    isPrepared = true;
    yield* role === "application" ? startApplication() : loadRecorder();
  }).pipe(
    Effect.provide(
      Layer.merge(
        NodeServices.layer,
        ConfigProvider.layer(ConfigProvider.fromUnknown({}))
      )
    )
  );

  const running = Effect.runFork(program);

  try {
    expect(isPrepared).toBe(true);

    if (role === "recorder") {
      expect(app.listenerCount("before-quit")).toBe(1);
      expect(app.listenerCount("window-all-closed")).toBe(1);
      expect(process.listenerCount("SIGTERM")).toBe(beforeTerm + 1);
      expect(process.listenerCount("SIGINT")).toBe(beforeInt + 1);
    } else {
      expect(app.listenerCount("ready")).toBe(1);
      expect(app.listenerCount("second-instance")).toBe(1);
    }
  } finally {
    await Effect.runPromise(Fiber.interrupt(running));
  }

  for (const name of [
    "ready",
    "second-instance",
    "before-quit",
    "window-all-closed",
    "activate",
  ]) {
    expect(app.listenerCount(name)).toBe(0);
  }

  expect(process.listenerCount("SIGTERM")).toBe(beforeTerm);
  expect(process.listenerCount("SIGINT")).toBe(beforeInt);

  return isPrepared;
};

describe("desktop process bootstrap", () => {
  afterEach(() => {
    app.removeAllListeners();
    vi.clearAllMocks();
  });

  it("sets up the application before readiness and releases its listeners", async () => {
    await expect(verifyStartup("application")).resolves.toBe(true);
  });

  it("sets up the recorder before readiness and releases its listeners", async () => {
    await expect(verifyStartup("recorder")).resolves.toBe(true);
  });
});
