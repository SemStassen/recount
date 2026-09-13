import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { ChildProcess, ChildProcessSpawner } from "effect/unstable/process";

import { ScreenpipeSession } from "./session.ts";

// A local stand-in for the native executable; no recording or Screenpipe build.
const childScript = `
  const http = require("node:http");
  const [mode, ...args] = process.argv.slice(1);
  if (mode === "exit") process.exit(1);
  if (mode === "stubborn") process.on("SIGTERM", () => {});
  const port = Number(args[args.indexOf("--port") + 1]);
  http.createServer((request, response) => {
    if (request.headers.authorization !== "Bearer " + process.env.SCREENPIPE_API_KEY) {
      response.writeHead(401).end();
      return;
    }
    if (mode === "unhealthy") {
      response.writeHead(503).end();
      return;
    }
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify(request.url.startsWith("/activity-summary") ? {
      apps: [],
      audio_summary: { segment_count: 0, speakers: [], top_transcriptions: [] },
      data_status: "complete",
      edited_files: [],
      key_texts: [],
      query_status: "complete",
      time_range: { start: "2026-06-09T12:00:00Z", end: "2026-06-09T13:00:00Z" },
      total_active_minutes: 0,
      total_frames: 0,
      windows: []
    } : {}));
  }).listen(port, "127.0.0.1");
`;

const makeSession = (mode: "healthy" | "stubborn" | "unhealthy" | "exit") =>
  Effect.gen(function* () {
    const native = yield* ChildProcessSpawner.ChildProcessSpawner;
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
          ChildProcess.make(
            process.execPath,
            ["-e", childScript, mode, ...command.args],
            command.options
          )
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
