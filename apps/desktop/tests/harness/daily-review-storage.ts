import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Effect, FileSystem, Layer } from "effect";

import { DailyReviewStore } from "../../src/main/daily-review/daily-review-store.ts";
import { WorkSuggestionStore } from "../../src/main/work-suggestions/work-suggestion-store.ts";

export const dailyReviewStorageTempLayer = Layer.unwrap(
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;

    const directory = yield* fileSystem.makeTempDirectoryScoped({
      prefix: "recount-daily-review-",
    });

    return Layer.mergeAll(
      WorkSuggestionStore.layer(directory),
      DailyReviewStore.layer(directory)
    );
  })
).pipe(Layer.provide(Layer.merge(NodeFileSystem.layer, NodePath.layer)));
