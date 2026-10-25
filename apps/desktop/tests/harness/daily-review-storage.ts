import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Effect, FileSystem, Layer, Path } from "effect";

import { DailyReviewPreferenceStore } from "../../src/main/daily-review/daily-review-preferences.ts";
import { WorkSuggestionStore } from "../../src/main/work-suggestions/work-suggestion-store.ts";

/** The suggestion day and review preference files, in a directory that lives as long as the layer. */
export const dailyReviewStorageTempLayer = Layer.unwrap(
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const directory = yield* fs.makeTempDirectoryScoped({
      prefix: "recount-daily-review-",
    });

    return Layer.mergeAll(
      WorkSuggestionStore.layer(path.join(directory, "suggestions")),
      DailyReviewPreferenceStore.layer(path.join(directory, "preferences.json"))
    );
  })
).pipe(Layer.provide(Layer.merge(NodeFileSystem.layer, NodePath.layer)));
