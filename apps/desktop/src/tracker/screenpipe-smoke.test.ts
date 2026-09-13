import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { ChildProcess, ChildProcessSpawner } from "effect/unstable/process";
import { vi } from "vite-plus/test";

import { ScreenObservationGetActivitySummaryReply } from "../dashboard/screen-observation/ipc-contract.ts";
import { TrackerConnection } from "./transport.ts";

const makeConnection = Effect.fn("makeConnection")(function* (
  dataDirectory: string
) {
  const context = yield* Layer.build(TrackerConnection.layer(dataDirectory));
  return Context.get(context, TrackerConnection);
});

describe.skipIf(process.env.RUN_SCREENPIPE_SMOKE !== "1")(
  "real Screenpipe smoke",
  () => {
    it.live(
      "collects authorized activity and stops the collector when paused",
      () =>
        Effect.gen(function* () {
          const fileSystem = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
          const desktopDirectory = yield* path.fromFileUrl(
            new URL("../..", import.meta.url)
          );
          const trackerEntry = path.join(
            desktopDirectory,
            "src",
            "tracker",
            "main.ts"
          );
          const executablePath = path.join(
            desktopDirectory,
            "resources",
            "screenpipe",
            process.platform,
            process.platform === "win32" ? "screenpipe.exe" : "screenpipe"
          );
          const dataDirectory = yield* fileSystem.makeTempDirectoryScoped({
            prefix: "recount-screenpipe-smoke-",
          });
          yield* fileSystem.writeFileString(
            path.join(dataDirectory, "tracker-state.json"),
            JSON.stringify({
              capturePreference: "enabled",
              authorization: {
                state: "authorized",
                userId: "smoke-test-user",
                expiresAt: new Date(Date.now() + 60_000).toISOString(),
              },
            })
          );
          const tracker = yield* spawner.spawn(
            ChildProcess.make("bun", [trackerEntry], {
              cwd: desktopDirectory,
              env: {
                RECOUNT_DESKTOP_DATA_DIR: dataDirectory,
                SCREENPIPE_EXECUTABLE: executablePath,
              },
              extendEnv: true,
              stdout: "ignore",
              stderr: "ignore",
            })
          );
          const connection = yield* makeConnection(dataDirectory);

          yield* Effect.tryPromise(async () => {
            await vi.waitFor(
              async () => {
                const reply = await Effect.runPromise(
                  connection.call({ method: "getStatus", payload: {} })
                );
                assert.deepNestedInclude(reply, {
                  ok: true,
                  value: { collector: "running" },
                });
              },
              { timeout: 15_000, interval: 250 }
            );
          });

          yield* Effect.sleep("5 seconds");
          const activity = yield* connection.call({
            method: "getActivitySummary",
            payload: { query: {} },
          });
          const decodedActivity = yield* Schema.decodeUnknownEffect(
            ScreenObservationGetActivitySummaryReply
          )(activity);
          assert.isTrue(decodedActivity.ok);
          if (decodedActivity.ok) {
            assert.isAbove(
              decodedActivity.value.apps.length,
              0,
              "Expected Screenpipe to observe at least one application."
            );
          }

          const paused = yield* connection.call({
            method: "setCapturePreference",
            payload: { preference: "paused" },
          });
          assert.deepNestedInclude(paused, {
            ok: true,
            value: {
              capturePreference: "paused",
              collector: "stopped",
              historyAvailability: "unavailableWhilePaused",
            },
          });

          yield* Effect.sleep("1 second");
          const pausedIntervalStart = new Date().toISOString();
          yield* Effect.sleep("2 seconds");
          const pausedIntervalEnd = new Date().toISOString();
          yield* connection.call({
            method: "setCapturePreference",
            payload: { preference: "enabled" },
          });
          yield* Effect.tryPromise(async () => {
            await vi.waitFor(
              async () => {
                const reply = await Effect.runPromise(
                  connection.call({ method: "getStatus", payload: {} })
                );
                assert.deepNestedInclude(reply, {
                  ok: true,
                  value: { collector: "running" },
                });
              },
              { timeout: 15_000, interval: 250 }
            );
          });
          const pausedActivity = yield* connection.call({
            method: "getActivitySummary",
            payload: {
              query: { start: pausedIntervalStart, end: pausedIntervalEnd },
            },
          });
          const decodedPausedActivity = yield* Schema.decodeUnknownEffect(
            ScreenObservationGetActivitySummaryReply
          )(pausedActivity);
          assert.isTrue(decodedPausedActivity.ok);
          if (decodedPausedActivity.ok) {
            assert.isEmpty(
              decodedPausedActivity.value.apps,
              "Expected no activity to be recorded during the paused interval."
            );
          }

          yield* connection.call({ method: "shutdown", payload: {} });
          assert.strictEqual(yield* tracker.exitCode, 0);
        }).pipe(
          Effect.scoped,
          Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
        ),
      60_000
    );
  }
);
