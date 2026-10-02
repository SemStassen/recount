import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { ScreenObservationHistoryUnavailableError } from "@recount/interface/platform";
import type { Schema } from "effect";
import { Context, Effect, FileSystem, Layer, Path } from "effect";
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
import { TrackerError, Tracker } from "../../../src/tracker/tracker.ts";
import { activityQuery } from "../../fixtures/activity-query.ts";

const status = {
  capturePreference: "paused",
  screenpipeState: "stopped",
  historyAvailability: "unavailableWhilePaused",
} as const;

const setup = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const directory = yield* fs.makeTempDirectoryScoped({
    prefix: "recount-rpc-",
  });

  let mutations = 0;

  const tracker = Tracker.of({
    handlePowerEvent: () => Effect.void,
    getCaptureStatus: Effect.succeed(status),
    setCapturePreference: () =>
      Effect.sync(() => {
        mutations += 1;

        return status;
      }),

    retryScreenpipeStartup: Effect.succeed(status),
    getActivitySummary: () =>
      Effect.fail(
        new TrackerError({ reason: "historyUnavailableWhilePaused" })
      ),
    shutdown: Effect.void,
  });

  yield* TrackerServer.layer(directory).pipe(
    Layer.provide(TrackerRpcHandlersLayer),
    Layer.provide(RpcShutdown.layer),
    Layer.provide(Layer.succeed(Tracker, tracker)),
    Layer.build,
    Effect.map((context) => Context.get(context, TrackerServer))
  );

  const descriptor = yield* readDescriptor(
    fs,
    path.join(directory, "tracker.json")
  );

  const http = yield* HttpClient.HttpClient;

  const request = (
    token: string,
    tag = "getCaptureStatus",
    payload: Schema.Json = null
  ) =>
    http.execute(
      HttpClientRequest.post(`http://127.0.0.1:${descriptor.port}/rpc`).pipe(
        HttpClientRequest.bearerToken(token),
        HttpClientRequest.bodyJsonUnsafe([
          // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-construction -- This test intentionally constructs a raw malformed RPC wire request.
          { _tag: "Request", id: "1", tag, payload, headers: [] },
        ])
      )
    );

  const context = yield* Layer.build(TrackerConnection.layer(directory));

  return {
    http,
    url: `http://127.0.0.1:${descriptor.port}`,
    request,
    token: descriptor.token,
    client: Context.get(context, TrackerConnection),
    mutations: () => mutations,
  };
});

const dependencies = Layer.merge(NodeServices.layer, FetchHttpClient.layer);

describe("tracker Effect RPC", () => {
  it.effect("authenticates HTTP before accepting RPC messages", () =>
    Effect.gen(function* () {
      const { request, token } = yield* setup;
      assert.strictEqual((yield* request("")).status, 401);
      assert.strictEqual((yield* request("user-session-token")).status, 401);
      const valid = yield* request(token);
      assert.strictEqual(valid.status, 200);
      assert.include(yield* valid.text, '"screenpipeState":"stopped"');
    }).pipe(Effect.scoped, Effect.provide(dependencies))
  );

  it.effect("rejects malformed payloads without invoking the capture", () =>
    Effect.gen(function* () {
      const { request, token, mutations } = yield* setup;

      const response = yield* request(token, "setCapturePreference", {
        preference: "sometimes",
      });

      const body = yield* response.text;
      assert.include(body, '"Failure"');
      assert.strictEqual(mutations(), 0);
    }).pipe(Effect.scoped, Effect.provide(dependencies))
  );

  it.effect(
    "routes requests and rejects oversized bodies before dispatch",
    () =>
      Effect.gen(function* () {
        const { http, url, request, token, mutations } = yield* setup;
        assert.strictEqual((yield* http.get(`${url}/rpc`)).status, 404);
        assert.strictEqual((yield* http.post(`${url}/missing`)).status, 404);

        const oversized = {
          preference: "enabled",
          extra: "x".repeat(1024 * 1024),
        };

        assert.strictEqual(
          (yield* request(token, "setCapturePreference", oversized)).status,
          413
        );
        assert.strictEqual(
          (yield* request("wrong-token", "setCapturePreference", oversized))
            .status,
          401
        );
        assert.strictEqual(mutations(), 0);
      }).pipe(Effect.scoped, Effect.provide(dependencies))
  );

  it.effect("decodes typed successes and domain errors in the client", () =>
    Effect.gen(function* () {
      const { client } = yield* setup;
      assert.deepStrictEqual(yield* client.getCaptureStatus(), status);

      const error = yield* client
        .getActivitySummary({
          query: activityQuery,
        })
        .pipe(Effect.flip);

      assert.instanceOf(error, ScreenObservationHistoryUnavailableError);
    }).pipe(Effect.scoped, Effect.provide(dependencies))
  );
});
