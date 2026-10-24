import assert from "node:assert/strict";

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { DateTime, Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpBody } from "effect/http";

import { ScreenpipeClient } from "../../src/main/recorder/screenpipe/client.ts";
import { acquireHeadlessScreenpipe } from "./headless.ts";

const check = Effect.gen(function* () {
  const start = DateTime.makeUnsafe("2026-01-01T00:00:00Z");
  const end = DateTime.makeUnsafe("2026-01-02T00:00:00Z");

  // Omit both the removed mode flag and --disable-vision: ordinary startup
  // must serve history with capture stopped, without needing capture consent.
  yield* Effect.scoped(
    Effect.gen(function* () {
      const { clientContext } = yield* acquireHeadlessScreenpipe({
        disableVision: false,
      });

      const client = yield* ScreenpipeClient.pipe(
        Effect.provide(clientContext)
      );

      assert.equal((yield* client.getHealth).frame_status, "disabled");
      assert.equal(
        (yield* client.getRecordedActivitySummary({ start, end })).frameCount,
        0
      );
      yield* client.setCaptureEnabled(false);
      yield* client.checkHistoryReady;
    })
  );

  const {
    engine: { baseUrl, apiKey },
    clientContext,
  } = yield* acquireHeadlessScreenpipe({ disableVision: true });

  const client = yield* ScreenpipeClient.pipe(Effect.provide(clientContext));

  assert.equal((yield* client.getHealth).frame_status, "disabled");
  const summary = yield* client.getRecordedActivitySummary({ start, end });
  assert.equal(summary.frameCount, 0);
  assert.deepEqual(summary.apps, []);

  const evidence = yield* client.getRecordedActivityEvidence({
    start: DateTime.toEpochMillis(start),
    end: DateTime.toEpochMillis(end),
  });

  assert.equal(evidence.observations.length, 0);
  // Repeated stops are acknowledged without stopping the database/query server.
  yield* client.setCaptureEnabled(false);
  yield* client.setCaptureEnabled(false);
  assert.deepEqual(
    yield* client.getRecordedActivitySummary({ start, end }),
    summary
  );
  const control = yield* HttpClient.get(new URL("/capture", baseUrl));
  assert.equal(control.status, 403);

  const unauthorizedControl = yield* HttpClient.post(
    new URL("/capture", baseUrl),
    { body: HttpBody.jsonUnsafe({ enabled: true }) }
  );

  assert.equal(unauthorizedControl.status, 403);

  // --disable-vision is an independent safety guard: this headless check cannot capture.
  const blockedStart = yield* HttpClient.post(new URL("/capture", baseUrl), {
    headers: { Authorization: `Bearer ${apiKey}` },
    body: HttpBody.jsonUnsafe({ enabled: true }),
  });

  assert.equal(blockedStart.status, 503);
  yield* client.checkHistoryReady;
  const unauthorized = yield* HttpClient.get(new URL("/search", baseUrl));
  // The recording engine auth middleware deliberately returns 403 for missing/invalid tokens.
  assert.equal(unauthorized.status, 403);
  yield* Effect.log(
    "Local recording engine HTTP checks passed: default stopped startup, history readiness, validated summary/search responses, authenticated capture control, repeated stop, and disabled-vision safety. No capture started."
  );
});

NodeRuntime.runMain(
  Effect.scoped(check).pipe(
    Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
  )
);
