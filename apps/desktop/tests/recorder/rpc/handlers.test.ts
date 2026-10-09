import { describe, expect, it } from "@effect/vitest";
import { RecordedActivityHistoryUnavailableError } from "@recount/interface/platform";
import { Effect, Layer } from "effect";
import type { Schema } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";

import { RecorderError } from "../../../src/recorder/errors.ts";
import { recordedActivityQuery } from "../../fixtures/recorded-activity-query.ts";
import {
  acquireRecorderRpcHarness,
  recorderRpcDependenciesLayer,
} from "../../harness/recorder-rpc.ts";
import { RecorderSpy } from "../../services/recorder.ts";

const status = {
  captureEnabled: false,
  captureState: "stopped",
  historyAvailability: "unavailableWhileDisabled",
} as const;

const setup = Effect.gen(function* () {
  const harness = yield* acquireRecorderRpcHarness();
  const { descriptor, url } = yield* harness.startServer();
  const recorder = yield* RecorderSpy;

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
  recorderRpcDependenciesLayer,
  RecorderSpy.layer({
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
      expect((yield* request("")).status).toBe(401);
      expect((yield* request("user-session-token")).status).toBe(401);
      const valid = yield* request(token);
      expect(valid.status).toBe(200);
      expect(yield* valid.text).toContain('"captureState":"stopped"');
    }).pipe(Effect.scoped, Effect.provide(dependencies))
  );

  it.effect("rejects malformed payloads without invoking the capture", () =>
    Effect.gen(function* () {
      const { request, token, mutations } = yield* setup;

      const response = yield* request(token, "setCaptureEnabled", {
        enabled: "sometimes",
      });

      const body = yield* response.text;
      expect(body).toContain('"Failure"');
      expect(yield* mutations).toBe(0);
    }).pipe(Effect.scoped, Effect.provide(dependencies))
  );

  it.effect(
    "routes requests and rejects oversized bodies before dispatch",
    () =>
      Effect.gen(function* () {
        const { http, url, request, token, mutations } = yield* setup;
        expect((yield* http.get(`${url}/rpc`)).status).toBe(404);
        expect((yield* http.post(`${url}/missing`)).status).toBe(404);

        const oversized = {
          enabled: true,
          extra: "x".repeat(1024 * 1024),
        };

        expect(
          (yield* request(token, "setCaptureEnabled", oversized)).status
        ).toBe(413);
        expect(
          (yield* request("wrong-token", "setCaptureEnabled", oversized)).status
        ).toBe(401);
        expect(yield* mutations).toBe(0);
      }).pipe(Effect.scoped, Effect.provide(dependencies))
  );

  it.effect("decodes typed successes and domain errors in the client", () =>
    Effect.gen(function* () {
      const { client } = yield* setup;
      expect(yield* client.getCaptureStatus()).toStrictEqual(status);

      const error = yield* client
        .getRecordedActivitySummary({
          query: recordedActivityQuery,
        })
        .pipe(Effect.flip);

      expect(error).toBeInstanceOf(RecordedActivityHistoryUnavailableError);
    }).pipe(Effect.scoped, Effect.provide(dependencies))
  );
});
