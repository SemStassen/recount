import * as NodePath from "@effect/platform-node/NodePath";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, Path, PlatformError } from "effect";

import { RecorderPreferenceStore } from "./preference-store.ts";

describe("recorder preference persistence", () => {
  it.live(
    "loads and saves capture intent without leaving temporary files",
    () =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const directory = yield* fileSystem.makeTempDirectoryScoped();
        const statePath = path.join(directory, "recorder-preferences.json");
        yield* fileSystem.writeFileString(
          statePath,
          JSON.stringify({
            version: 1,
            value: { isCaptureEnabled: true },
          })
        );

        yield* Effect.gen(function* () {
          const recorderPreferenceStore = yield* RecorderPreferenceStore;
          const loaded = yield* recorderPreferenceStore.load;
          expect(loaded).toStrictEqual({
            isCaptureEnabled: true,
          });
          yield* recorderPreferenceStore.save({ isCaptureEnabled: false });
          const contents = yield* fileSystem.readFileString(statePath);
          expect(contents).toBe(
            JSON.stringify({ version: 1, value: { isCaptureEnabled: false } })
          );
          const reloaded = yield* recorderPreferenceStore.load;
          expect(reloaded).toStrictEqual({
            isCaptureEnabled: false,
          });
          const entries = yield* fileSystem.readDirectory(directory);
          expect(entries).toStrictEqual(["recorder-preferences.json"]);
        }).pipe(Effect.provide(RecorderPreferenceStore.layer(directory)));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );

  it.effect(
    "cleans partial writes and dies with the write failure when cleanup also fails",
    () =>
      Effect.gen(function* () {
        const writeError = PlatformError.badArgument({
          module: "FileSystem",
          method: "writeFileString",
        });

        const cleanupError = PlatformError.badArgument({
          module: "FileSystem",
          method: "remove",
        });

        const removed: Array<string> = [];

        const fs = FileSystem.makeNoop({
          makeDirectory: () => Effect.void,
          writeFileString: () => Effect.fail(writeError),
          rename: () =>
            Effect.die(new Error("A partial write must not be renamed")),
          remove: (path) =>
            Effect.sync(() => {
              removed.push(path);
            }).pipe(Effect.andThen(Effect.fail(cleanupError))),
        });

        const defect = yield* Effect.gen(function* () {
          const recorderPreferenceStore = yield* RecorderPreferenceStore;

          return yield* recorderPreferenceStore.save({
            isCaptureEnabled: false,
          });
        }).pipe(
          Effect.catchDefect(Effect.succeed),
          Effect.provide(
            RecorderPreferenceStore.layer("/test").pipe(
              Layer.provide(
                Layer.merge(
                  NodePath.layer,
                  Layer.succeed(FileSystem.FileSystem, fs)
                )
              )
            )
          )
        );

        expect(defect).toBe(writeError);
        expect(removed).toHaveLength(1);
        expect(removed[0]).toMatch(/\/test\/\..+\.tmp$/u);
      })
  );
});
