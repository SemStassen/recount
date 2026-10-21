import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";

import { LocalDatabase } from "./local-database.ts";
import { ProductionDatabaseOrigin } from "./planetscale-database.ts";
import { PreviewDatabaseOrigin } from "./preview-database.ts";
import { isPreviewStage } from "./stage.ts";

export const ApplicationHyperdrive = Cloudflare.Hyperdrive.Connection(
  "hyperdrive",
  Effect.gen(function* () {
    const isLocalDevelopment = yield* Alchemy.ALCHEMY_DEV;

    if (isLocalDevelopment) {
      const databaseOrigin = yield* LocalDatabase;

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
        origin: yield* PreviewDatabaseOrigin,
        originConnectionLimit: 5,
        caching: { disabled: true },
      };
    }

    return {
      origin: yield* ProductionDatabaseOrigin,
      caching: { disabled: true },
    };
  }).pipe(Effect.orDie)
);
