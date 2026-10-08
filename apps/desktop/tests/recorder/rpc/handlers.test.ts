import { assert, describe, it } from "@effect/vitest";
import { RecordedActivityHistoryUnavailableError } from "@recount/interface/platform";
import { Effect, Layer } from "effect";
import type { Schema } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";

import { RecorderError } from "../../../src/recorder/errors.ts";
import { recordedActivityQuery } from "../../fixtures/recorded-activity-query.ts";
import {
  makeRecorderRpcHarness,
  recorderRpcTestLayer,
} from "../../harness/recorder-rpc.ts";
import { RecorderTest } from "../../services/recorder.ts";

const status = {
  captureEnabled: false,
  captureState: "stopped",
  historyAvailability: "unavailableWhileDisabled",
} as const;

const setup = Effect.gen(function* () {
  const harness = yield* makeRecorderRpcHarness();
  const { descriptor, url } = yield* harness.startServer;
  const recorder = yield* RecorderTest;

  const http = yield* HttpClient.HttpClient;

  const request = (
    token: string,
    tag = "getCaptureStatus",
    payload: Schema.Json = null
  ) =>
    http.execute(
      HttpClientRequest.post(`${url}/rpc`).pipe(
        HttpClientRequest.bearerToken(token),
        HttpClientRequest.bodyJsonUnsafe([
          // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-construction -- This test intentionally constructs a raw malformed RPC wire request.
          { _tag: "Request", id: "1", tag, payload, headers: [] },
        ])
      )
    );

  return {
    http,
    url,
    request,
    token: descriptor.token,
    client: harness.client,
    mutations: recorder.calls.pipe(
      Effect.map(
        (calls) =>
          calls.filter((call) => call.method === "setCaptureEnabled").length
      )
    ),
  };
});

const dependencies = Layer.merge(
  recorderRpcTestLayer,
  RecorderTest.layer({
    getCaptureStatus: Effect.succeed(status),
    setCaptureEnabled: () => Effect.succeed(status),
    getRecordedActivitySummary: () =>
      Effect.fail(
        new RecorderError({ reason: "historyUnavailableWhileDisabled" })
      ),
  })
);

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
      assert.strictEqual(yield* mutations, 0);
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
        assert.strictEqual(yield* mutations, 0);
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
