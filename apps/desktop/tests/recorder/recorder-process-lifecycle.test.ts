import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, FileSystem, Layer, Path } from "effect";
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

describe("recorder process lifecycle", () => {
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

        const recorderEntry = yield* path.fromFileUrl(
          new URL("fixtures/recorder-host.ts", import.meta.url)
        );

        yield* fileSystem.chmod(fixturePath, 0o755);

        const dataDirectory = yield* fileSystem.makeTempDirectoryScoped({
          prefix: "recount-recorder-process-",
        });

        const startsPath = path.join(dataDirectory, "collector-starts.txt");
        yield* fileSystem.writeFileString(
          path.join(dataDirectory, "recorder-preferences.json"),
          JSON.stringify({
            captureEnabled: true,
          })
        );

        const command = ChildProcess.make("bun", [recorderEntry], {
          cwd: path.resolve(path.dirname(recorderEntry), "../../.."),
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
                captureEnabled: true,
                captureState: "ready",
                historyAvailability: "available",
              });
            },
            // Allow the session's ten-second readiness budget plus cold process startup.
            { timeout: 15_000 }
          );
        });

        const secondDesktopClient = yield* makeConnection(dataDirectory);
        assert.deepStrictEqual(yield* secondDesktopClient.getCaptureStatus(), {
          captureEnabled: true,
          captureState: "ready",
          historyAvailability: "available",
        });
        assert.isTrue(yield* first.isRunning);
        const starts = yield* fileSystem.readFileString(startsPath);
        assert.strictEqual(starts.trim().split("\n").length, 1);

        yield* first.kill({ forceKillAfter: "5 seconds" });
        assert.strictEqual(yield* first.exitCode, 0);
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
      ),
    30_000
  );
});
