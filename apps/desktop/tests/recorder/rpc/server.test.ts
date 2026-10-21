import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";

import {
  acquireRecorderRpcHarness,
  recorderRpcDependenciesLayer,
} from "../../harness/recorder-rpc.ts";
import { RecorderSpy } from "../../services/recorder.ts";

const status = {
  captureEnabled: true,
  capture: { phase: "ready" },
  historyAvailability: "available",
} as const;

const recorderLayer = RecorderSpy.layer({
  getCaptureStatus: Effect.succeed(status),
});

describe("recorder local transport", () => {
  it.effect("rediscovers the recorder after restart and token rotation", () =>
    Effect.gen(function* () {
      const { client, startServer } = yield* acquireRecorderRpcHarness();

      const runServer = Effect.gen(function* () {
        const { descriptor } = yield* startServer();
        expect(yield* client.getCaptureStatus()).toStrictEqual(status);

        return descriptor;
      }).pipe(Effect.scoped);

      const first = yield* runServer;
      const second = yield* runServer;
      expect(first.token).not.toBe(second.token);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(recorderRpcDependenciesLayer, recorderLayer))
    )
  );
});
