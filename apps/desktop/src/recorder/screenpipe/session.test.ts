import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, expect, it } from "@effect/vitest";
import { Config, Deferred, Effect, Fiber, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/http";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { TestClock } from "effect/testing";

import { recordedActivityQuery } from "../../../tests/fixtures/recorded-activity-query.ts";
import { acquireScreenpipeSession } from "./session.ts";

const makeSessionHarness = (
  mode: "healthy" | "stubborn" | "unhealthy" | "exit"
) =>
  Effect.gen(function* () {
    const nativeSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const path = yield* Path.Path;

    const fixturePath = yield* path.fromFileUrl(
      new URL(
        "../../../tests/recorder/fixtures/fake-screenpipe.ts",
        import.meta.url
      )
    );

    let handle: ChildProcessSpawner.ChildProcessHandle | undefined;

    const childSpawned =
      yield* Deferred.make<ChildProcessSpawner.ChildProcessHandle>();

    const spawner = ChildProcessSpawner.make((command) =>
      Effect.gen(function* () {
        expect(command._tag).toBe("StandardCommand");

        if (!ChildProcess.isStandardCommand(command)) {
          return yield* Effect.die(
            new Error("Expected a single Screenpipe command.")
          );
        }

        expect(command.command).toBe(process.execPath);
        expect(command.options.env?.PATH).toBe(
          yield* Config.String("PATH").pipe(Effect.orDie)
        );
        expect(command.options.env?.SCREENPIPE_DATA_DIR).toBe(
          "/test/screenpipe"
        );
        const port = command.args.at(2);
        expect(port).toBeDefined();
        expect(Number(port)).toBeGreaterThan(0);
        expect(command.args).toStrictEqual([
          "record",
          "--port",
          port,
          "--data-dir",
          "/test/screenpipe",
          "--disable-audio",
          "--disable-telemetry",
          "--disable-keyboard-capture",
          "--disable-clipboard-capture",
          "--auto-destruct-pid",
          String(process.pid),
        ]);
        handle = yield* nativeSpawner.spawn(
          ChildProcess.make("bun", [fixturePath, ...command.args], {
            ...command.options,
            env: {
              ...command.options.env,
              FAKE_SCREENPIPE_MODE: mode,
            },
            extendEnv: true,
          })
        );

        yield* Deferred.succeed(childSpawned, handle);

        return handle;
      })
    );

    const acquire = acquireScreenpipeSession({
      executablePath: process.execPath,
      dataDirectory: "/test/screenpipe",
    }).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner)
    );

    return {
      acquire,
      waitForChild: Deferred.await(childSpawned),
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
      const session = yield* makeSessionHarness("healthy");
      yield* Effect.scoped(
        Effect.gen(function* () {
          const screenpipe = yield* session.acquire;

          const summary = yield* screenpipe.getRecordedActivitySummary(
            recordedActivityQuery
          );

          expect(summary.apps).toStrictEqual([]);
          expect(yield* session.child().isRunning).toBe(true);
        })
      );
      expect(yield* session.child().isRunning).toBe(false);
    }).pipe(Effect.provide(dependencies))
  );

  // Windows forcibly terminates on SIGTERM, so it cannot exercise this POSIX failure.
  it.skipIf(process.platform === "win32")(
    "forces a child that ignores graceful termination to exit",
    async () => {
      let hasWatchdogFired = false;
      let watchdog: ReturnType<typeof setTimeout> | undefined;

      try {
        await Effect.runPromise(
          Effect.gen(function* () {
            const session = yield* makeSessionHarness("stubborn");
            yield* Effect.scoped(
              Effect.gen(function* () {
                yield* session.acquire;
                // A failing regression must release its child instead of hanging the suite.
                watchdog = setTimeout(() => {
                  hasWatchdogFired = true;
                  process.kill(session.child().pid, "SIGKILL");
                }, 5000);
              })
            );
            expect(
              hasWatchdogFired,
              "Session cleanup exceeded its grace period."
            ).toBe(false);
            expect(yield* session.child().isRunning).toBe(false);
          }).pipe(Effect.provide(dependencies))
        );
      } finally {
        clearTimeout(watchdog);
      }
    },
    10_000
  );

  it.effect("releases the child when readiness fails", () =>
    Effect.gen(function* () {
      const session = yield* makeSessionHarness("unhealthy");

      const acquisitionFiber = yield* Effect.scoped(session.acquire).pipe(
        Effect.forkChild
      );

      // Spawn a real child before fast-forwarding the readiness timeout.
      const child = yield* session.waitForChild;
      yield* TestClock.adjust("30 seconds");

      const timeoutError = yield* Fiber.join(acquisitionFiber).pipe(
        Effect.flip
      );

      expect(timeoutError).toMatchObject({ reason: "readinessTimeout" });
      expect(yield* child.isRunning).toBe(false);
    }).pipe(Effect.provide(dependencies))
  );

  it.live("fails acquisition when the child exits during startup", () =>
    Effect.gen(function* () {
      const session = yield* makeSessionHarness("exit");
      const exit = yield* Effect.scoped(session.acquire).pipe(Effect.exit);
      expect(exit._tag).toBe("Failure");
      expect(yield* session.child().isRunning).toBe(false);
    }).pipe(Effect.provide(dependencies))
  );
});
