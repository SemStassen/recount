import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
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
    }),
  };
});

const verifyStartup = async (role: "application" | "recorder") => {
  const beforeTerm = process.listenerCount("SIGTERM");
  const beforeInt = process.listenerCount("SIGINT");
  let isPrepared = false;

  const program = Effect.gen(function* () {
    const path = yield* Path.Path;
    assert.isTrue(yield* prepareDesktop(role));
    assert.strictEqual(
      vi.spyOn(app, "requestSingleInstanceLock").mock.calls.length,
      1
    );
    assert.deepStrictEqual(vi.spyOn(app, "setPath").mock.calls, [
      [
        "userData",
        path.join(
          "/test/app-data",
          role === "application" ? "Recount Application" : "Recount Recorder"
        ),
      ],
    ]);
    assert.strictEqual(vi.spyOn(app, "whenReady").mock.calls.length, 0);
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
    assert.isTrue(isPrepared);

    if (role === "recorder") {
      assert.strictEqual(app.listenerCount("before-quit"), 1);
      assert.strictEqual(app.listenerCount("window-all-closed"), 1);
      assert.strictEqual(process.listenerCount("SIGTERM"), beforeTerm + 1);
      assert.strictEqual(process.listenerCount("SIGINT"), beforeInt + 1);
    } else {
      assert.strictEqual(app.listenerCount("ready"), 1);
      assert.strictEqual(app.listenerCount("second-instance"), 1);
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
    assert.strictEqual(app.listenerCount(name), 0);
  }

  assert.strictEqual(process.listenerCount("SIGTERM"), beforeTerm);
  assert.strictEqual(process.listenerCount("SIGINT"), beforeInt);

  return isPrepared;
};

describe("desktop process bootstrap", () => {
  afterEach(() => {
    app.removeAllListeners();
    vi.clearAllMocks();
  });

  it("sets up the application before readiness and releases its listeners", async () => {
    assert.isTrue(await verifyStartup("application"));
  });

  it("sets up the recorder before readiness and releases its listeners", async () => {
    assert.isTrue(await verifyStartup("recorder"));
  });
});
