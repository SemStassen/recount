#!/usr/bin/env bun

import { createServer } from "node:http";

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Layer, Path, Schema } from "effect";
import { HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http";

import { encodedRecordedActivityQuery } from "../../fixtures/recorded-activity-query.ts";

const args = process.argv.slice(2);

const port = Number(args[args.indexOf("--port") + 1]);

const dataDirectory = args[args.indexOf("--data-dir") + 1];

// oxlint-disable-next-line recount/no-direct-env -- The subprocess fixture selects its behavior through the test runner's environment.
const mode = process.env.FAKE_SCREENPIPE_MODE ?? "healthy";

const watchedPid = Number(args[args.indexOf("--auto-destruct-pid") + 1]);

if (!Number.isInteger(watchedPid) || watchedPid <= 0) {
  throw new Error("Expected --auto-destruct-pid for the recorder owner.");
}

// A timed-out test runner cannot run Effect finalizers. Do not leave its fake
// sidecar alive indefinitely and exhaust the host's process table.
const parentWatch = setInterval(() => {
  try {
    // Model the pinned recording engine's explicit PID watcher, rather than silently
    // providing owner-death cleanup even when the production flag is missing.
    process.kill(watchedPid, 0);
  } catch {
    process.exit(1);
  }
}, 1000);

parentWatch.unref();

if (mode === "exit") {
  process.exit(1);
}

if (mode === "stubborn") {
  process.on("SIGTERM", () => {
    // Intentionally ignore graceful termination to exercise forced cleanup.
  });
}

const activitySummary = {
  apps: [],
  audio_summary: { segment_count: 0, speakers: [], top_transcriptions: [] },
  data_status: "complete",
  edited_files: [],
  key_texts: [],
  query_status: "complete",
  time_range: encodedRecordedActivityQuery,
  total_active_minutes: 0,
  total_frames: 0,
  windows: [],
};

let isCaptureEnabled = false;

let healthChecks = 0;

const app = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;

  if (
    // oxlint-disable-next-line recount/no-direct-env -- Match Screenpipe's environment-based API key contract.
    request.headers.authorization !== `Bearer ${process.env.SCREENPIPE_API_KEY}`
  ) {
    return HttpServerResponse.empty({ status: 401 });
  }

  if (mode === "unhealthy") {
    return HttpServerResponse.empty({ status: 503 });
  }

  if (request.url === "/capture") {
    if (request.method === "POST") {
      const body = yield* Schema.decodeUnknownEffect(
        Schema.Struct({ enabled: Schema.Boolean })
      )(yield* request.json);

      if (mode === "stop-rejected" && !body.enabled) {
        return HttpServerResponse.empty({ status: 503 });
      }

      isCaptureEnabled = body.enabled;
      healthChecks = 0;
    }

    return HttpServerResponse.jsonUnsafe({ enabled: isCaptureEnabled });
  }

  healthChecks += 1;

  let frameStatus = "disabled";

  if (isCaptureEnabled) {
    frameStatus = mode === "stale" && healthChecks > 1 ? "stale" : "ok";
  }

  return HttpServerResponse.jsonUnsafe(
    request.url.startsWith("/activity-summary")
      ? activitySummary
      : {
          frame_status: frameStatus,
          vision_db_write_stalled: false,
          audio_status: "disabled",
        }
  );
});

const program = Effect.gen(function* () {
  const path = yield* Path.Path;

  const startsPath =
    // oxlint-disable-next-line recount/no-direct-env -- The test runner supplies the fixture's recording engine-start log path.
    process.env.FAKE_SCREENPIPE_STARTS_PATH ??
    // oxlint-disable-next-line recount/no-direct-env -- Preserve the default log path only when no fixture mode was explicitly supplied.
    (process.env.FAKE_SCREENPIPE_MODE === undefined &&
    dataDirectory !== undefined
      ? path.join(dataDirectory, "..", "recording-engine-starts.txt")
      : undefined);

  if (startsPath !== undefined) {
    const fileSystem = yield* FileSystem.FileSystem;
    yield* fileSystem.writeFileString(startsPath, `${process.pid}\n`, {
      flag: "a",
    });
  }

  yield* HttpServer.serveEffect(app);

  return yield* Effect.never;
}).pipe(
  Effect.scoped,
  Effect.provide(
    Layer.merge(
      NodeServices.layer,
      NodeHttpServer.layer(createServer, { host: "127.0.0.1", port })
    )
  )
);

NodeRuntime.runMain(program);
