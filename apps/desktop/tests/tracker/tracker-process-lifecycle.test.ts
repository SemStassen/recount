import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, FileSystem, Layer, Path } from "effect";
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

describe("tracker process lifecycle", () => {
  it.live(
    "outlives desktop clients and releases capture on complete stop",
    () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

        const fixturePath = yield* path.fromFileUrl(
          new URL("fixtures/fake-screenpipe.ts", import.meta.url)
        );

        const trackerEntry = yield* path.fromFileUrl(
          new URL("fixtures/tracker-host.ts", import.meta.url)
        );

        yield* fileSystem.chmod(fixturePath, 0o755);

        const dataDirectory = yield* fileSystem.makeTempDirectoryScoped({
          prefix: "recount-tracker-process-",
        });

        const startsPath = path.join(dataDirectory, "collector-starts.txt");
        yield* fileSystem.writeFileString(
          path.join(dataDirectory, "tracker-state.json"),
          JSON.stringify({
            capturePreference: "enabled",
          })
        );

        const command = ChildProcess.make("bun", [trackerEntry], {
          cwd: path.resolve(path.dirname(trackerEntry), "../../.."),
          env: {
            RECOUNT_DESKTOP_DATA_DIR: dataDirectory,
            SCREENPIPE_EXECUTABLE: fixturePath,
            FAKE_SCREENPIPE_STARTS_PATH: startsPath,
          },
          extendEnv: true,
          stdout: "ignore",
          stderr: "ignore",
        });

        const first = yield* spawner.spawn(command);
        const firstDesktopClient = yield* makeConnection(dataDirectory);

        yield* Effect.tryPromise(async () => {
          await vi.waitFor(
            async () => {
              const reply = await Effect.runPromise(
                firstDesktopClient.getCaptureStatus()
              );

              assert.deepStrictEqual(reply, {
                capturePreference: "enabled",
                screenpipeState: "running",
                historyAvailability: "available",
              });
            },
            // Allow the session's ten-second readiness budget plus cold process startup.
            { timeout: 15_000 }
          );
        });

        const secondDesktopClient = yield* makeConnection(dataDirectory);
        assert.deepStrictEqual(yield* secondDesktopClient.getCaptureStatus(), {
          capturePreference: "enabled",
          screenpipeState: "running",
          historyAvailability: "available",
        });
        assert.isTrue(yield* first.isRunning);
        const starts = yield* fileSystem.readFileString(startsPath);
        assert.strictEqual(starts.trim().split("\n").length, 1);

        yield* secondDesktopClient.shutdown();
        assert.strictEqual(yield* first.exitCode, 0);
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
      ),
    30_000
  );
});
