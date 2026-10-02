import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { ScreenObservationFailedError } from "@recount/interface/platform";
import {
  Context,
  Deferred,
  Effect,
  Fiber,
  FileSystem,
  Layer,
  Path,
} from "effect";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
} from "effect/unstable/http";

import { TrackerConnection } from "../../../src/shared/tracker-connection/client.ts";
import { readDescriptor } from "../../../src/shared/tracker-connection/discovery.ts";
import { TrackerRpcHandlersLayer } from "../../../src/tracker/rpc/handlers.ts";
import { TrackerServer } from "../../../src/tracker/rpc/server.ts";
import { RpcShutdown } from "../../../src/tracker/rpc/shutdown.ts";
import { Tracker } from "../../../src/tracker/tracker.ts";
import { activityQuery } from "../../fixtures/activity-query.ts";
import { emptyActivitySummary } from "../../fixtures/activity-summary.ts";

const status = {
  capturePreference: "enabled",
  screenpipeState: "running",
  historyAvailability: "available",
} as const;

const tracker = Tracker.of({
  handlePowerEvent: () => Effect.void,
  getCaptureStatus: Effect.succeed(status),
  setCapturePreference: () => Effect.succeed(status),
  retryScreenpipeStartup: Effect.succeed(status),
  getActivitySummary: () => Effect.succeed(emptyActivitySummary),
  shutdown: Effect.void,
});

describe("tracker local transport", () => {
  it.effect("does not exit after a failed shutdown reply is buffered", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const dataDirectory = yield* fileSystem.makeTempDirectoryScoped({
        prefix: "recount-shutdown-failure-",
      });

      const context = yield* TrackerServer.layer(dataDirectory).pipe(
        Layer.provide(TrackerRpcHandlersLayer),
        Layer.provide(RpcShutdown.layer),
        Layer.provide(
          Layer.succeed(Tracker, {
            ...tracker,
            shutdown: Effect.die(new Error("capture could not stop")),
          })
        ),
        Layer.build
      );

      const server = Context.get(context, TrackerServer);

      const clientContext = yield* Layer.build(
        TrackerConnection.layer(dataDirectory)
      );

      const client = Context.get(clientContext, TrackerConnection);
      const exit = yield* server.shutdownRequested.pipe(Effect.forkScoped);
      const error = yield* client.shutdown().pipe(Effect.flip);

      assert.ok(error instanceof ScreenObservationFailedError);
      assert.deepStrictEqual(yield* client.getCaptureStatus(), status);
      yield* Effect.yieldNow;
      assert.strictEqual(exit.pollUnsafe(), undefined);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
    )
  );

  it.effect(
    "waits for the shutdown batch rather than an unrelated response",
    () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const http = yield* HttpClient.HttpClient;
        const shutdown = yield* RpcShutdown;
        const requested = yield* Deferred.make<boolean>();
        const historyStarted = yield* Deferred.make<boolean>();
        const releaseHistory = yield* Deferred.make<boolean>();

        const dataDirectory = yield* fileSystem.makeTempDirectoryScoped({
          prefix: "recount-shutdown-batch-",
        });

        const context = yield* TrackerServer.layer(dataDirectory).pipe(
          Layer.provide(TrackerRpcHandlersLayer),
          Layer.provide(
            Layer.succeed(RpcShutdown, {
              ...shutdown,
              request: shutdown.request.pipe(
                Effect.tap(() => Deferred.succeed(requested, true))
              ),
            })
          ),
          Layer.provide(
            Layer.succeed(Tracker, {
              ...tracker,
              getActivitySummary: () =>
                Deferred.succeed(historyStarted, true).pipe(
                  Effect.andThen(Deferred.await(releaseHistory)),
                  Effect.as(emptyActivitySummary)
                ),
            })
          ),
          Layer.build
        );

        const server = Context.get(context, TrackerServer);

        const descriptor = yield* readDescriptor(
          fileSystem,
          path.join(dataDirectory, "tracker.json")
        );

        const batch = yield* http
          .execute(
            HttpClientRequest.post(
              `http://127.0.0.1:${descriptor.port}/rpc`
            ).pipe(
              HttpClientRequest.bearerToken(descriptor.token),
              HttpClientRequest.bodyJsonUnsafe([
                {
                  // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-construction -- Exercise multiple RPC requests in one real HTTP response.
                  _tag: "Request",
                  id: "1",
                  tag: "shutdown",
                  payload: null,
                  headers: [],
                },
                {
                  // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-construction -- Keep the shutdown response unbuffered until this history request completes.
                  _tag: "Request",
                  id: "2",
                  tag: "getActivitySummary",
                  payload: {
                    query: activityQuery,
                  },
                  headers: [],
                },
              ])
            )
          )
          .pipe(
            Effect.flatMap((response) => response.text),
            Effect.forkScoped
          );

        const exit = yield* server.shutdownRequested.pipe(Effect.forkScoped);

        yield* Deferred.await(requested);
        yield* Deferred.await(historyStarted);

        const clientContext = yield* Layer.build(
          TrackerConnection.layer(dataDirectory)
        );

        const client = Context.get(clientContext, TrackerConnection);
        assert.deepStrictEqual(yield* client.getCaptureStatus(), status);
        yield* Effect.yieldNow;
        assert.strictEqual(exit.pollUnsafe(), undefined);
        assert.strictEqual(batch.pollUnsafe(), undefined);

        yield* Deferred.succeed(releaseHistory, true);
        const body = yield* Fiber.join(batch);
        assert.include(body, '"requestId":"1"');
        assert.notInclude(body, '"Failure"');
        yield* Fiber.join(exit);
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.mergeAll(
            NodeServices.layer,
            FetchHttpClient.layer,
            RpcShutdown.layer
          )
        )
      )
  );

  it.effect(
    "serves multiple desktop connections without owning their lifetime",
    () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const dataDirectory = yield* fileSystem.makeTempDirectoryScoped({
          prefix: "recount-tracker-test-",
        });

        yield* TrackerServer.layer(dataDirectory).pipe(
          Layer.provide(TrackerRpcHandlersLayer),
          Layer.provide(RpcShutdown.layer),
          Layer.provide(Layer.succeed(Tracker, tracker)),
          Layer.build,
          Effect.map((serverContext) =>
            Context.get(serverContext, TrackerServer)
          )
        );

        const firstContext = yield* Layer.build(
          TrackerConnection.layer(dataDirectory)
        );

        const first = Context.get(firstContext, TrackerConnection);
        assert.deepStrictEqual(yield* first.getCaptureStatus(), status);

        const secondContext = yield* Layer.build(
          TrackerConnection.layer(dataDirectory)
        );

        const second = Context.get(secondContext, TrackerConnection);
        assert.deepStrictEqual(yield* second.getCaptureStatus(), status);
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
          Layer.provide(RpcShutdown.layer),
          Layer.provide(Layer.succeed(Tracker, tracker)),
          Layer.build,
          Effect.map((serverContext) =>
            Context.get(serverContext, TrackerServer)
          )
        );
        assert.deepStrictEqual(yield* client.getCaptureStatus(), status);
      }).pipe(Effect.scoped);

      yield* runServer;
      yield* runServer;
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
    )
  );
});
