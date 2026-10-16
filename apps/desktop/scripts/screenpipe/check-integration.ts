import assert from "node:assert/strict";

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { DateTime, Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";

import { acquireHeadlessScreenpipe } from "./headless.ts";

const check = Effect.gen(function* () {
  const { client, baseUrl } = yield* acquireHeadlessScreenpipe;
  const start = DateTime.makeUnsafe("2026-01-01T00:00:00Z");
  const end = DateTime.makeUnsafe("2026-01-02T00:00:00Z");
  const summary = yield* client.getRecordedActivitySummary({ start, end });
  assert.equal(summary.frameCount, 0);
  assert.deepEqual(summary.apps, []);

  const evidence = yield* client.getRecordedActivityEvidence({
    start: DateTime.toEpochMillis(start),
    end: DateTime.toEpochMillis(end),
  });

  assert.equal(evidence.observations.length, 0);
  const unauthorized = yield* HttpClient.get(new URL("/search", baseUrl));
  // The collector auth middleware deliberately returns 403 for missing/invalid tokens.
  assert.equal(unauthorized.status, 403);
  yield* Effect.log(
    "Local collector HTTP checks passed: health, validated summary/search responses, and authentication. Capture disabled."
  );
});

NodeRuntime.runMain(
  Effect.scoped(check).pipe(
    Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
  )
);
