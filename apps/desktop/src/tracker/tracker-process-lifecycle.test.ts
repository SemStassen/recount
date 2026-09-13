import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Context, Effect, FileSystem, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { ChildProcess, ChildProcessSpawner } from "effect/unstable/process";
import { vi } from "vite-plus/test";

import { TrackerConnection } from "./transport.ts";

const makeConnection = Effect.fn("makeConnection")(function* (
  dataDirectory: string
) {
  const context = yield* Layer.build(TrackerConnection.layer(dataDirectory));
  return Context.get(context, TrackerConnection);
});

describe("tracker process lifecycle", () => {
  it.live(
    "outlives dashboard clients and prevents duplicate collectors",
    () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
        const fixturePath = yield* path.fromFileUrl(
          new URL("test-fixtures/fake-screenpipe.ts", import.meta.url)
        );
        const trackerEntry = yield* path.fromFileUrl(
          new URL("main.ts", import.meta.url)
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
            authorization: {
              state: "authorized",
              userId: "user-1",
              expiresAt: "2099-01-01T00:00:00.000Z",
            },
          })
        );
        const command = ChildProcess.make("bun", [trackerEntry], {
          cwd: path.resolve(path.dirname(trackerEntry), "../.."),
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
        const firstDashboard = yield* makeConnection(dataDirectory);

        yield* Effect.tryPromise(async () => {
          await vi.waitFor(
            async () => {
              const reply = await Effect.runPromise(
                firstDashboard.call({ method: "getStatus", payload: {} })
              );
              assert.deepStrictEqual(reply, {
                ok: true,
                value: {
                  capturePreference: "enabled",
                  authorization: "authorized",
                  collector: "running",
                  historyAvailability: "available",
                },
              });
            },
            { timeout: 5000 }
          );
        });

        const second = yield* spawner.spawn(command);
        assert.strictEqual(yield* second.exitCode, 0);

        const secondDashboard = yield* makeConnection(dataDirectory);
        assert.deepStrictEqual(
          yield* secondDashboard.call({ method: "getStatus", payload: {} }),
          {
            ok: true,
            value: {
              capturePreference: "enabled",
              authorization: "authorized",
              collector: "running",
              historyAvailability: "available",
            },
          }
        );
        assert.isTrue(yield* first.isRunning);
        const starts = yield* fileSystem.readFileString(startsPath);
        assert.strictEqual(starts.trim().split("\n").length, 1);

        yield* secondDashboard.call({ method: "shutdown", payload: {} });
        assert.strictEqual(yield* first.exitCode, 0);
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
      ),
    15_000
  );
});
