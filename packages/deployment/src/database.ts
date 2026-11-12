import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import { Effect } from "effect";

import { localDatabaseOrigin } from "./local-database.ts";
import { productionDatabaseOrigin } from "./planetscale-database.ts";
import { previewDatabaseOrigin } from "./preview-database.ts";
import { isPreviewStage } from "./stage.ts";

// The PlanetScale database runs in AWS eu-central-1 (`eu-central`). A Worker placed there makes
// each query a short round trip, which matters most for a transaction of many queries, such as an Import.
export const workerPlacementNearDatabase = { region: "aws:eu-central-1" };

export const applicationHyperdrive = Cloudflare.Hyperdrive.Connection(
  "hyperdrive",
  Effect.gen(function* () {
    const isLocalDevelopment = yield* Alchemy.ALCHEMY_DEV;

    if (isLocalDevelopment) {
      const databaseOrigin = yield* localDatabaseOrigin;

      return {
        origin: databaseOrigin,
        dev: databaseOrigin,
        caching: { disabled: true },
      };
    }

    const stack = yield* Alchemy.Stack;

    if (isPreviewStage(stack.stage)) {
      // Previews share the production node, so keep their pools small.
      return {
        origin: yield* previewDatabaseOrigin,
        originConnectionLimit: 5,
        caching: { disabled: true },
      };
    }

    return {
      origin: yield* productionDatabaseOrigin,
      caching: { disabled: true },
    };
  }).pipe(Effect.orDie)
);
