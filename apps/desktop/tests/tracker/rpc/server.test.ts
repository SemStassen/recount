import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, FileSystem, Layer } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import { TrackerConnection } from "../../../src/connection/client.ts";
import { TrackerCapture } from "../../../src/tracker/capture.ts";
import type { TrackerCaptureShape } from "../../../src/tracker/capture.ts";
import { TrackerRpcHandlersLayer } from "../../../src/tracker/rpc/handlers.ts";
import { TrackerServer } from "../../../src/tracker/rpc/server.ts";
import { TrackerShutdown } from "../../../src/tracker/rpc/shutdown.ts";

const status = {
  capturePreference: "enabled",
  authorization: "authorized",
  collector: "running",
  historyAvailability: "available",
} as const;

const capture = {
  handlePowerEvent: () => Effect.void,
  getStatus: Effect.succeed(status),
  setCapturePreference: () => Effect.succeed(status),
  updateAuthorization: () => Effect.succeed(status),
  retryCollector: Effect.succeed(status),
  getActivitySummary: () => Effect.succeed({ apps: [] }),
  shutdown: Effect.void,
} satisfies TrackerCaptureShape;

describe("tracker local transport", () => {
  it.effect(
    "serves multiple dashboard connections without owning their lifetime",
    () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const dataDirectory = yield* fileSystem.makeTempDirectoryScoped({
          prefix: "recount-tracker-test-",
        });
        yield* TrackerServer.layer(dataDirectory).pipe(
          Layer.provide(TrackerRpcHandlersLayer),
          Layer.provide(TrackerShutdown.layer),
          Layer.provide(Layer.succeed(TrackerCapture, capture)),
          Layer.build,
          Effect.map((serverContext) =>
            Context.get(serverContext, TrackerServer)
          )
        );

        const firstContext = yield* Layer.build(
          TrackerConnection.layer(dataDirectory)
        );
        const first = Context.get(firstContext, TrackerConnection);
        assert.deepStrictEqual(yield* first.getStatus(), status);

        const secondContext = yield* Layer.build(
          TrackerConnection.layer(dataDirectory)
        );
        const second = Context.get(secondContext, TrackerConnection);
        assert.deepStrictEqual(yield* second.getStatus(), status);
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
      )
  );
  it.effect("rediscovers the tracker after its port and token change", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const dataDirectory = yield* fs.makeTempDirectoryScoped({
        prefix: "recount-rpc-restart-",
      });
      const context = yield* Layer.build(
        TrackerConnection.layer(dataDirectory)
      );
      const client = Context.get(context, TrackerConnection);
      const runServer = Effect.gen(function* () {
        yield* TrackerServer.layer(dataDirectory).pipe(
          Layer.provide(TrackerRpcHandlersLayer),
          Layer.provide(TrackerShutdown.layer),
          Layer.provide(Layer.succeed(TrackerCapture, capture)),
          Layer.build,
          Effect.map((serverContext) =>
            Context.get(serverContext, TrackerServer)
          )
        );
        assert.deepStrictEqual(yield* client.getStatus(), status);
      }).pipe(Effect.scoped);
      yield* runServer;
      yield* runServer;
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
    )
  );
});
