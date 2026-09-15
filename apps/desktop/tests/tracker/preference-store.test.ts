import { NodeServices } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Effect, FileSystem, Path } from "effect";

import { TrackerPreferenceStore } from "../../src/tracker/preference-store.ts";

describe("tracker preference persistence", () => {
  it.live(
    "loads legacy files without authority and writes only the preference",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const directory = yield* fs.makeTempDirectoryScoped();
        const statePath = path.join(directory, "tracker-state.json");
        yield* fs.writeFileString(
          statePath,
          JSON.stringify({
            capturePreference: "enabled",
            // Even an obsolete or malformed authorization snapshot is irrelevant.
            authorization: { obsolete: true },
          })
        );

        yield* Effect.gen(function* () {
          const store = yield* TrackerPreferenceStore;
          assert.deepStrictEqual(yield* store.load, {
            capturePreference: "enabled",
          });
          yield* store.save({ capturePreference: "paused" });
          assert.strictEqual(
            yield* fs.readFileString(statePath),
            JSON.stringify({ capturePreference: "paused" })
          );
          assert.deepStrictEqual(yield* store.load, {
            capturePreference: "paused",
          });
          assert.deepStrictEqual(yield* fs.readDirectory(directory), [
            "tracker-state.json",
          ]);
        }).pipe(Effect.provide(TrackerPreferenceStore.layer(directory)));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );
});
