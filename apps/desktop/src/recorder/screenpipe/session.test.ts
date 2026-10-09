import { NodeServices } from "@effect/platform-node";
import { assert, describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/http";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import { recordedActivityQuery } from "../../../tests/fixtures/recorded-activity-query.ts";
import { acquireScreenpipeSession } from "./session.ts";

const makeSession = (mode: "healthy" | "stubborn" | "unhealthy" | "exit") =>
  Effect.gen(function* () {
    const native = yield* ChildProcessSpawner.ChildProcessSpawner;
    const path = yield* Path.Path;

    const fixturePath = yield* path.fromFileUrl(
      new URL(
        "../../../tests/recorder/fixtures/fake-screenpipe.ts",
        import.meta.url
      )
    );

    let handle: ChildProcessSpawner.ChildProcessHandle | undefined;

    const spawner = ChildProcessSpawner.make((command) =>
      Effect.gen(function* () {
        expect(command._tag).toBe("StandardCommand");

        if (!ChildProcess.isStandardCommand(command)) {
          return yield* Effect.die("Expected a single Screenpipe command.");
        }

        expect(command.command).toBe(process.execPath);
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

    const acquire = acquireScreenpipeSession({
      executablePath: process.execPath,
      dataDirectory: "/test/screenpipe",
    }).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner)
    );

    return {
      acquire,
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
          expect(
            (yield* screenpipe.getRecordedActivitySummary(
              recordedActivityQuery
            )).apps
          ).toStrictEqual([]);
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
            const session = yield* makeSession("stubborn");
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

  it.live(
    "releases the child when readiness fails",
    () =>
      Effect.gen(function* () {
        const session = yield* makeSession("unhealthy");
        const exit = yield* Effect.scoped(session.acquire).pipe(Effect.exit);
        expect(exit._tag).toBe("Failure");
        expect(yield* session.child().isRunning).toBe(false);
      }).pipe(Effect.provide(dependencies)),
    40_000
  );

  it.live("fails acquisition when the child exits during startup", () =>
    Effect.gen(function* () {
      const session = yield* makeSession("exit");
      const exit = yield* Effect.scoped(session.acquire).pipe(Effect.exit);
      expect(exit._tag).toBe("Failure");
      expect(yield* session.child().isRunning).toBe(false);
    }).pipe(Effect.provide(dependencies))
  );
});
