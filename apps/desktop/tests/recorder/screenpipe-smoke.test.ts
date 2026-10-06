import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { RecordedActivitySummary } from "@recount/interface/platform";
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

import { RecorderConnection } from "../../src/shared/recorder-connection/client.ts";

const makeConnection = Effect.fn("desktop/makeConnection")(function* (
  dataDirectory: string
) {
  const context = yield* Layer.build(RecorderConnection.layer(dataDirectory));

  return Context.get(context, RecorderConnection);
});

describe.skipIf(process.env.RUN_SCREENPIPE_SMOKE !== "1")(
  "real Screenpipe smoke",
  () => {
    it.live(
      "collects local activity and stops the collector when disabled",
      () =>
        Effect.gen(function* () {
          const fileSystem = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

          const desktopDirectory = yield* path.fromFileUrl(
            new URL("../..", import.meta.url)
          );

          const recorderEntry = path.join(
            desktopDirectory,
            "tests",
            "recorder",
            "fixtures",
            "recorder-host.ts"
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
            path.join(dataDirectory, "recorder-preferences.json"),
            JSON.stringify({
              captureEnabled: true,
            })
          );

          const recorder = yield* spawner.spawn(
            ChildProcess.make("bun", [recorderEntry], {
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

                assert.deepNestedInclude(reply, { captureState: "ready" });
              },
              { timeout: 45_000, interval: 250 }
            );
          });
          yield* Effect.sleep("5 seconds");
          const now = yield* DateTime.now;

          const activity = yield* connection.getRecordedActivitySummary({
            query: {
              start: DateTime.subtractDuration(now, Duration.minutes(1)),
              end: now,
            },
          });

          const decodedActivity = yield* Schema.decodeUnknownEffect(
            RecordedActivitySummary
          )(activity);

          assert.isAbove(
            decodedActivity.apps.length,
            0,
            "Expected Screenpipe to observe at least one application."
          );

          const disabled = yield* connection.setCaptureEnabled({
            enabled: false,
          });

          assert.deepNestedInclude(disabled, {
            captureEnabled: false,
            captureState: "stopped",
            historyAvailability: "unavailableWhileDisabled",
          });

          yield* Effect.sleep("1 second");
          const disabledIntervalStart = yield* DateTime.now;
          yield* Effect.sleep("2 seconds");
          const disabledIntervalEnd = yield* DateTime.now;
          yield* connection.setCaptureEnabled({ enabled: true });
          yield* Effect.tryPromise(async () => {
            await vi.waitFor(
              async () => {
                const reply = await Effect.runPromise(
                  connection.getCaptureStatus()
                );

                assert.deepNestedInclude(reply, { captureState: "ready" });
              },
              { timeout: 45_000, interval: 250 }
            );
          });

          const disabledActivity = yield* connection.getRecordedActivitySummary(
            {
              query: { start: disabledIntervalStart, end: disabledIntervalEnd },
            }
          );

          const decodedDisabledActivity = yield* Schema.decodeUnknownEffect(
            RecordedActivitySummary
          )(disabledActivity);

          assert.isEmpty(
            decodedDisabledActivity.apps,
            "Expected no activity to be recorded during the disabled interval."
          );

          yield* recorder.kill({ forceKillAfter: "5 seconds" });
          assert.strictEqual(yield* recorder.exitCode, 0);
        }).pipe(
          Effect.scoped,
          Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
        ),
      120_000
    );
  }
);
