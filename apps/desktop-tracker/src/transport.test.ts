import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, FileSystem, Layer } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import type { TrackerController } from "./controller.ts";
import { makeTrackerServer, TrackerConnection } from "./transport.ts";

const status = {
  capturePreference: "enabled",
  authorization: "authorized",
  collector: "running",
  historyAvailability: "available",
} as const;

describe("tracker local transport", () => {
  it.effect(
    "serves multiple dashboard connections without owning their lifetime",
    () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const dataDirectory = yield* fileSystem.makeTempDirectoryScoped({
          prefix: "recount-tracker-test-",
        });
        const controller = {
          getStatus: Effect.succeed(status),
          setCapturePreference: () => Effect.succeed(status),
          updateAuthorization: () => Effect.succeed(status),
          retryCollector: Effect.succeed(status),
          getActivitySummary: () => Effect.succeed({ apps: [] }),
          shutdown: Effect.void,
        } as TrackerController;
        yield* makeTrackerServer({
          dataDirectory,
          controller: Effect.succeed(controller),
        });

        const firstContext = yield* Layer.build(
          TrackerConnection.layer(dataDirectory)
        );
        const first = Context.get(firstContext, TrackerConnection);
        assert.deepStrictEqual(
          yield* first.call({ method: "getStatus", payload: {} }),
          { ok: true, value: status }
        );

        const secondContext = yield* Layer.build(
          TrackerConnection.layer(dataDirectory)
        );
        const second = Context.get(secondContext, TrackerConnection);
        assert.deepStrictEqual(
          yield* second.call({ method: "getStatus", payload: {} }),
          { ok: true, value: status }
        );
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
      )
  );
});
