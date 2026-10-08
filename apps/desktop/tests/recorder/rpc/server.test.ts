import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";

import {
  makeRecorderRpcHarness,
  recorderRpcTestLayer,
} from "../../harness/recorder-rpc.ts";
import { RecorderTest } from "../../services/recorder.ts";

const status = {
  captureEnabled: true,
  captureState: "ready",
  historyAvailability: "available",
} as const;

const recorderLayer = RecorderTest.layer({
  getCaptureStatus: Effect.succeed(status),
});

describe("recorder local transport", () => {
  it.effect("rediscovers the recorder after its port and token change", () =>
    Effect.gen(function* () {
      const { client, startServer } = yield* makeRecorderRpcHarness();

      const runServer = Effect.gen(function* () {
        const { descriptor } = yield* startServer;
        assert.deepStrictEqual(yield* client.getCaptureStatus(), status);

        return descriptor;
      }).pipe(Effect.scoped);

      const first = yield* runServer;
      const second = yield* runServer;
      assert.notStrictEqual(first.token, second.token);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(recorderRpcTestLayer, recorderLayer))
    )
  );
});
