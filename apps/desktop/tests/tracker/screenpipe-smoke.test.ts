import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { ActivitySummary } from "@recount/interface/platform";
import {
  Context,
  DateTime,
  Duration,
  Effect,
  FileSystem,
  Layer,
  Path,
  Schema,
} from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { ChildProcess, ChildProcessSpawner } from "effect/unstable/process";
import { vi } from "vite-plus/test";

import { TrackerConnection } from "../../src/shared/tracker-connection/client.ts";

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
      "collects local activity and stops the collector when paused",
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
            "tests",
            "tracker",
            "fixtures",
            "tracker-host.ts"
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
                  connection.getCaptureStatus()
                );

                assert.deepNestedInclude(reply, { screenpipeState: "running" });
              },
              { timeout: 45_000, interval: 250 }
            );
          });
          yield* Effect.sleep("5 seconds");
          const now = yield* DateTime.now;

          const activity = yield* connection.getActivitySummary({
            query: {
              start: DateTime.subtractDuration(now, Duration.minutes(1)),
              end: now,
            },
          });

          const decodedActivity =
            yield* Schema.decodeUnknownEffect(ActivitySummary)(activity);

          assert.isAbove(
            decodedActivity.apps.length,
            0,
            "Expected Screenpipe to observe at least one application."
          );

          const paused = yield* connection.setCapturePreference({
            preference: "paused",
          });

          assert.deepNestedInclude(paused, {
            capturePreference: "paused",
            screenpipeState: "stopped",
            historyAvailability: "unavailableWhilePaused",
          });

          yield* Effect.sleep("1 second");
          const pausedIntervalStart = yield* DateTime.now;
          yield* Effect.sleep("2 seconds");
          const pausedIntervalEnd = yield* DateTime.now;
          yield* connection.setCapturePreference({ preference: "enabled" });
          yield* Effect.tryPromise(async () => {
            await vi.waitFor(
              async () => {
                const reply = await Effect.runPromise(
                  connection.getCaptureStatus()
                );

                assert.deepNestedInclude(reply, { screenpipeState: "running" });
              },
              { timeout: 45_000, interval: 250 }
            );
          });

          const pausedActivity = yield* connection.getActivitySummary({
            query: { start: pausedIntervalStart, end: pausedIntervalEnd },
          });

          const decodedPausedActivity =
            yield* Schema.decodeUnknownEffect(ActivitySummary)(pausedActivity);

          assert.isEmpty(
            decodedPausedActivity.apps,
            "Expected no activity to be recorded during the paused interval."
          );

          yield* connection.shutdown();
          assert.strictEqual(yield* tracker.exitCode, 0);
        }).pipe(
          Effect.scoped,
          Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
        ),
      120_000
    );
  }
);
