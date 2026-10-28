import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";

import { productionStage } from "./stage.ts";

/**
 * Holds every file the application stores, for each stage. Each purpose uses
 * its own key prefix, such as `avatars/`, so lifecycle rules can target it.
 * The bucket is private: Workers decide which files to serve.
 */
export const applicationBucket = Cloudflare.R2.Bucket(
  "files",
  Effect.gen(function* () {
    const stack = yield* Alchemy.Stack;

    // Only production files are worth keeping when a stage is destroyed.
    return { forceDestroy: stack.stage !== productionStage };
  })
);
