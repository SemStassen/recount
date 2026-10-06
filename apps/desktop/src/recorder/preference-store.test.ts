import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Effect, FileSystem, Path } from "effect";

import { RecorderPreferenceStore } from "./preference-store.ts";

describe("recorder preference persistence", () => {
  it.live("loads and atomically updates the capture-enabled setting", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped();
      const statePath = path.join(directory, "recorder-preferences.json");
      yield* fs.writeFileString(
        statePath,
        JSON.stringify({
          captureEnabled: true,
        })
      );

      yield* Effect.gen(function* () {
        const store = yield* RecorderPreferenceStore;
        assert.deepStrictEqual(yield* store.load, {
          captureEnabled: true,
        });
        yield* store.save({ captureEnabled: false });
        assert.strictEqual(
          yield* fs.readFileString(statePath),
          JSON.stringify({ captureEnabled: false })
        );
        assert.deepStrictEqual(yield* store.load, {
          captureEnabled: false,
        });
        assert.deepStrictEqual(yield* fs.readDirectory(directory), [
          "recorder-preferences.json",
        ]);
      }).pipe(Effect.provide(RecorderPreferenceStore.layer(directory)));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );
});
