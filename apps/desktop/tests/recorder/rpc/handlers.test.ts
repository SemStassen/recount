import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { RecordedActivityHistoryUnavailableError } from "@recount/interface/platform";
import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import { RecorderError } from "../../../src/recorder/errors.ts";
import { Recorder } from "../../../src/recorder/recorder.ts";
import { RecorderRpcHandlersLayer } from "../../../src/recorder/rpc/handlers.ts";
import { RecorderServerLayer } from "../../../src/recorder/rpc/server.ts";
import { RecorderConnection } from "../../../src/shared/recorder-connection/client.ts";
import {
  RecorderDescriptor,
  recorderDescriptorFilename,
} from "../../../src/shared/recorder-connection/protocol.ts";
import { recordedActivityQuery } from "../../fixtures/recorded-activity-query.ts";

const status = {
  captureEnabled: false,
  captureState: "stopped",
  historyAvailability: "unavailableWhileDisabled",
} as const;

const setup = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const directory = yield* fs.makeTempDirectoryScoped({
    prefix: "recount-rpc-",
  });

  let mutations = 0;

  const recorder = Recorder.of({
    getRecordedActivityEvidence: () =>
      Effect.fail(
        new RecorderError({ reason: "historyUnavailableWhileDisabled" })
      ),
    handlePowerEvent: () => Effect.void,
    getCaptureStatus: Effect.succeed(status),
    setCaptureEnabled: () =>
      Effect.sync(() => {
        mutations += 1;

        return status;
      }),

    retryCapture: Effect.succeed(status),
    getRecordedActivitySummary: () =>
      Effect.fail(
        new RecorderError({ reason: "historyUnavailableWhileDisabled" })
      ),
    shutdown: Effect.void,
  });

  yield* RecorderServerLayer(directory).pipe(
    Layer.provide(RecorderRpcHandlersLayer),
    Layer.provide(Layer.succeed(Recorder, recorder)),
    Layer.build
  );

  const descriptor = yield* fs
    .readFileString(path.join(directory, recorderDescriptorFilename))
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(RecorderDescriptor))
      )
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

  const context = yield* Layer.build(RecorderConnection.layer(directory));

  return {
    http,
    url: `http://127.0.0.1:${descriptor.port}`,
    request,
    token: descriptor.token,
    client: Context.get(context, RecorderConnection),
    mutations: () => mutations,
  };
});

const dependencies = Layer.merge(NodeServices.layer, FetchHttpClient.layer);

describe("recorder Effect RPC", () => {
  it.effect("authenticates HTTP before accepting RPC messages", () =>
    Effect.gen(function* () {
      const { request, token } = yield* setup;
      assert.strictEqual((yield* request("")).status, 401);
      assert.strictEqual((yield* request("user-session-token")).status, 401);
      const valid = yield* request(token);
      assert.strictEqual(valid.status, 200);
      assert.include(yield* valid.text, '"captureState":"stopped"');
    }).pipe(Effect.scoped, Effect.provide(dependencies))
  );

  it.effect("rejects malformed payloads without invoking the capture", () =>
    Effect.gen(function* () {
      const { request, token, mutations } = yield* setup;

      const response = yield* request(token, "setCaptureEnabled", {
        enabled: "sometimes",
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
          enabled: true,
          extra: "x".repeat(1024 * 1024),
        };

        assert.strictEqual(
          (yield* request(token, "setCaptureEnabled", oversized)).status,
          413
        );
        assert.strictEqual(
          (yield* request("wrong-token", "setCaptureEnabled", oversized))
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
        .getRecordedActivitySummary({
          query: recordedActivityQuery,
        })
        .pipe(Effect.flip);

      assert.instanceOf(error, RecordedActivityHistoryUnavailableError);
    }).pipe(Effect.scoped, Effect.provide(dependencies))
  );
});
