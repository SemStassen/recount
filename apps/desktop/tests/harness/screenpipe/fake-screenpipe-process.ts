#!/usr/bin/env bun

// Replaces the Screenpipe executable, with the same command line, port, API key and
// capture routes, but it captures nothing. It appends each start and request to
// FAKE_SCREENPIPE_LOG as a JSON line, so the test can see what crossed the boundary.

// oxlint-disable-next-line effecttsgo/node-builtin-import -- NodeHttpServer.layer takes node:http createServer.
import { createServer } from "node:http";

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Config, Effect, FileSystem, Schedule, Schema } from "effect";
import { HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http";

import { encodedRecordedActivityQuery } from "../../fixtures/recorded-activity-query.ts";
import type { FakeScreenpipeLogEntry } from "./fake-screenpipe.ts";
import { FakeScreenpipeMode } from "./fake-screenpipe.ts";

const args = process.argv.slice(2);

const watchedPid = Number(args[args.indexOf("--auto-destruct-pid") + 1]);

// Recount must always send its own PID. Without it, a crashed Recount leaves
// Screenpipe capturing. The fake refuses to start, so a missing flag fails each test.
if (!Number.isInteger(watchedPid) || watchedPid <= 0) {
  throw new Error("Expected --auto-destruct-pid for the recorder owner.");
}

const program = Effect.gen(function* () {
  const mode = yield* Config.schema(FakeScreenpipeMode, "FAKE_SCREENPIPE_MODE");
  const logPath = yield* Config.String("FAKE_SCREENPIPE_LOG");
  const apiKey = yield* Config.String("SCREENPIPE_API_KEY");

  const fileSystem = yield* FileSystem.FileSystem;

  const log = (entry: FakeScreenpipeLogEntry) =>
    fileSystem.writeFileString(logPath, `${JSON.stringify(entry)}\n`, {
      flag: "a",
    });

  yield* log({ event: "started", pid: process.pid });

  // Models Screenpipe's parent PID watcher. It also keeps a test runner that
  // died without running finalizers from leaving fakes behind. An exited
  // process still answers `kill(pid, 0)` until it is reaped, so the log entry,
  // not the fake's PID, tells a test that the watcher fired.
  yield* Effect.sync(() => {
    try {
      process.kill(watchedPid, 0);

      return true;
    } catch {
      return false;
    }
  }).pipe(
    Effect.repeat({
      schedule: Schedule.spaced("250 millis"),
      until: (isOwnerAlive) => !isOwnerAlive,
    }),
    Effect.andThen(log({ event: "owner exited" })),
    Effect.andThen(Effect.sync(() => process.exit(1))),
    Effect.forkChild
  );

  if (mode === "exits") {
    return yield* Effect.sync(() => process.exit(1));
  }

  // Screenpipe exits on SIGTERM, even with a request in progress. The stubborn
  // fake ignores it, so only a forced kill stops it.
  process.on("SIGTERM", () => {
    if (mode !== "stubborn") {
      process.exit(0);
    }
  });

  let isCaptureEnabled = false;

  let hasDroppedRequest = false;

  const app = Effect.gen(function* () {
    const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

    const body =
      httpServerRequest.method === "POST"
        ? yield* httpServerRequest.json.pipe(
            Effect.flatMap(
              Schema.decodeUnknownEffect(
                Schema.Struct({
                  enabled: Schema.Boolean,
                  request_permissions: Schema.Boolean,
                })
              )
            )
          )
        : undefined;

    yield* log({
      event: "request",
      method: httpServerRequest.method,
      url: httpServerRequest.url,
      body,
    });

    if (httpServerRequest.headers.authorization !== `Bearer ${apiKey}`) {
      return HttpServerResponse.empty({ status: 401 });
    }

    if (mode === "drop-first-request" && !hasDroppedRequest) {
      hasDroppedRequest = true;

      return yield* Effect.never;
    }

    if (mode === "unhealthy") {
      return HttpServerResponse.empty({ status: 503 });
    }

    if (httpServerRequest.url === "/capture") {
      if (body !== undefined) {
        if (mode === "stop-rejected" && !body.enabled) {
          return HttpServerResponse.empty({ status: 503 });
        }

        isCaptureEnabled = body.enabled;
      }

      return HttpServerResponse.jsonUnsafe({ enabled: isCaptureEnabled });
    }

    if (httpServerRequest.url.startsWith("/activity-summary")) {
      return HttpServerResponse.jsonUnsafe({
        apps: [],
        audio_summary: {
          segment_count: 0,
          speakers: [],
          top_transcriptions: [],
        },
        data_status: "complete",
        edited_files: [],
        key_texts: [],
        query_status: "complete",
        time_range: encodedRecordedActivityQuery,
        total_active_minutes: 0,
        total_frames: 0,
        windows: [],
      });
    }

    return HttpServerResponse.jsonUnsafe({
      frame_status: isCaptureEnabled ? "ok" : "disabled",
      vision_db_write_stalled: false,
      audio_status: "disabled",
    });
  });

  return yield* HttpServer.serveEffect(app).pipe(
    Effect.andThen(Effect.never),
    Effect.scoped,
    Effect.provide(
      NodeHttpServer.layer(createServer, {
        host: "127.0.0.1",
        port: Number(args[args.indexOf("--port") + 1]),
      })
    )
  );
});

NodeRuntime.runMain(program.pipe(Effect.provide(NodeServices.layer)));
