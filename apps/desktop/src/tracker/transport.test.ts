import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, Layer } from "effect";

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
      Effect.scoped(
        Effect.gen(function* () {
          const dataDirectory = yield* Effect.acquireRelease(
            Effect.promise(
              async () =>
                await mkdtemp(path.join(tmpdir(), "recount-tracker-test-"))
            ),
            (directory) =>
              Effect.promise(async () => {
                await rm(directory, { recursive: true, force: true });
              })
          );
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
        })
      )
  );
});
