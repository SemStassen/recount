import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Path } from "effect";

import { RecorderPreferenceStore } from "./preference-store.ts";

describe("recorder preference persistence", () => {
  it.live(
    "loads and saves capture intent without leaving temporary files",
    () =>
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
          expect(yield* store.load).toStrictEqual({
            captureEnabled: true,
          });
          yield* store.save({ captureEnabled: false });
          expect(yield* fs.readFileString(statePath)).toBe(
            JSON.stringify({ captureEnabled: false })
          );
          expect(yield* store.load).toStrictEqual({
            captureEnabled: false,
          });
          expect(yield* fs.readDirectory(directory)).toStrictEqual([
            "recorder-preferences.json",
          ]);
        }).pipe(Effect.provide(RecorderPreferenceStore.layer(directory)));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );
});
