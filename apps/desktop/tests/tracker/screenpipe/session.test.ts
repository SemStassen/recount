import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { ChildProcess, ChildProcessSpawner } from "effect/unstable/process";

import { ScreenpipeSession } from "../../../src/tracker/screenpipe/session.ts";

const makeSession = (mode: "healthy" | "stubborn" | "unhealthy" | "exit") =>
  Effect.gen(function* () {
    const native = yield* ChildProcessSpawner.ChildProcessSpawner;
    const path = yield* Path.Path;
    const fixturePath = yield* path.fromFileUrl(
      new URL("../test-fixtures/fake-screenpipe.ts", import.meta.url)
    );
    let handle: ChildProcessSpawner.ChildProcessHandle | undefined;
    const spawner = ChildProcessSpawner.make((command) =>
      Effect.gen(function* () {
        assert.strictEqual(command._tag, "StandardCommand");
        if (command._tag !== "StandardCommand") {
          return yield* Effect.die("Expected a single Screenpipe command.");
        }
        assert.strictEqual(command.command, process.execPath);
        const port = command.args.at(2);
        assert.ok(port !== undefined && Number(port) > 0);
        assert.deepStrictEqual(command.args, [
          "record",
          "--port",
          port,
          "--data-dir",
          "/test/screenpipe",
          "--disable-audio",
          "--disable-telemetry",
          "--disable-keyboard-capture",
          "--disable-clipboard-capture",
        ]);
        handle = yield* native.spawn(
          ChildProcess.make("bun", [fixturePath, ...command.args], {
            ...command.options,
            env: {
              ...command.options.env,
              FAKE_SCREENPIPE_MODE: mode,
            },
            extendEnv: true,
          })
        );
        return handle;
      })
    );
    const layer = ScreenpipeSession.layer({
      executablePath: process.execPath,
      dataDirectory: "/test/screenpipe",
    }).pipe(
      Layer.provide(
        Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, spawner)
      )
    );
    return {
      acquire: Layer.build(layer).pipe(
        Effect.map((context) => Context.get(context, ScreenpipeSession))
      ),
      child: () => {
        assert.ok(handle);
        return handle;
      },
    };
  });

const dependencies = Layer.merge(NodeServices.layer, FetchHttpClient.layer);

describe("Screenpipe session", () => {
  it.live("acquires an authenticated session and releases the child", () =>
    Effect.gen(function* () {
      const session = yield* makeSession("healthy");
      yield* Effect.scoped(
        Effect.gen(function* () {
          const screenpipe = yield* session.acquire;
          assert.deepStrictEqual(
            (yield* screenpipe.getActivitySummary()).apps,
            []
          );
          assert.isTrue(yield* session.child().isRunning);
        })
      );
      assert.isFalse(yield* session.child().isRunning);
    }).pipe(Effect.provide(dependencies))
  );

  // Windows forcibly terminates on SIGTERM, so it cannot exercise this POSIX failure.
  it.skipIf(process.platform === "win32")(
    "forces a child that ignores graceful termination to exit",
    async () => {
      let watchdogFired = false;
      let watchdog: ReturnType<typeof setTimeout> | undefined;
      try {
        await Effect.runPromise(
          Effect.gen(function* () {
            const session = yield* makeSession("stubborn");
            yield* Effect.scoped(
              Effect.gen(function* () {
                yield* session.acquire;
                // A failing regression must release its child instead of hanging the suite.
                watchdog = setTimeout(() => {
                  watchdogFired = true;
                  process.kill(session.child().pid, "SIGKILL");
                }, 5000);
              })
            );
            assert.isFalse(
              watchdogFired,
              "Session cleanup exceeded its grace period."
            );
            assert.isFalse(yield* session.child().isRunning);
          }).pipe(Effect.provide(dependencies))
        );
      } finally {
        clearTimeout(watchdog);
      }
    },
    10_000
  );

  it.live(
    "releases the child when readiness fails",
    () =>
      Effect.gen(function* () {
        const session = yield* makeSession("unhealthy");
        const exit = yield* Effect.scoped(session.acquire).pipe(Effect.exit);
        assert.strictEqual(exit._tag, "Failure");
        assert.isFalse(yield* session.child().isRunning);
      }).pipe(Effect.provide(dependencies)),
    15_000
  );

  it.live("fails acquisition when the child exits during startup", () =>
    Effect.gen(function* () {
      const session = yield* makeSession("exit");
      const exit = yield* Effect.scoped(session.acquire).pipe(Effect.exit);
      assert.strictEqual(exit._tag, "Failure");
      assert.isFalse(yield* session.child().isRunning);
    }).pipe(Effect.provide(dependencies))
  );
});
