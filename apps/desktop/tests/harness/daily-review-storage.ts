import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Effect, FileSystem, Layer } from "effect";

import { DailyReviewStore } from "../../src/main/daily-review/daily-review-store.ts";
import { WorkSuggestionStore } from "../../src/main/work-suggestions/work-suggestion-store.ts";

/**
 * The suggestion file and the daily review file, in a directory that exists as long as the layer.
 */
export const dailyReviewStorageTempLayer = Layer.unwrap(
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;

    const directory = yield* fs.makeTempDirectoryScoped({
      prefix: "recount-daily-review-",
    });

    return Layer.mergeAll(
      WorkSuggestionStore.layer(directory),
      DailyReviewStore.layer(directory)
    );
  })
).pipe(Layer.provide(Layer.merge(NodeFileSystem.layer, NodePath.layer)));
