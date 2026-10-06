import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, FileSystem, Layer } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import { Recorder } from "../../../src/recorder/recorder.ts";
import { RecorderRpcHandlersLayer } from "../../../src/recorder/rpc/handlers.ts";
import { RecorderServerLayer } from "../../../src/recorder/rpc/server.ts";
import { RecorderConnection } from "../../../src/shared/recorder-connection/client.ts";
import { emptyRecordedActivitySummary } from "../../fixtures/recorded-activity-summary.ts";

const status = {
  captureEnabled: true,
  captureState: "ready",
  historyAvailability: "available",
} as const;

const recorder = Recorder.of({
  getRecordedActivityEvidence: (query) =>
    Effect.succeed({ ...query, observations: [] }),
  handlePowerEvent: () => Effect.void,
  getCaptureStatus: Effect.succeed(status),
  setCaptureEnabled: () => Effect.succeed(status),
  retryCapture: Effect.succeed(status),
  getRecordedActivitySummary: () =>
    Effect.succeed(emptyRecordedActivitySummary),
  shutdown: Effect.void,
});

describe("recorder local transport", () => {
  it.effect("rediscovers the recorder after its port and token change", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;

      const dataDirectory = yield* fs.makeTempDirectoryScoped({
        prefix: "recount-rpc-restart-",
      });

      const context = yield* Layer.build(
        RecorderConnection.layer(dataDirectory)
      );

      const client = Context.get(context, RecorderConnection);

      const runServer = Effect.gen(function* () {
        yield* RecorderServerLayer(dataDirectory).pipe(
          Layer.provide(RecorderRpcHandlersLayer),
          Layer.provide(Layer.succeed(Recorder, recorder)),
          Layer.build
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
