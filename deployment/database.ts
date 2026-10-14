import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";

import { LocalDatabase } from "./local-database.ts";
import { ProductionDatabase } from "./neon-database.ts";

export const DatabaseConnection = Cloudflare.Hyperdrive.Connection(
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

    const applicationBranch = yield* ProductionDatabase;

    return {
      origin: applicationBranch.origin,
      caching: { disabled: true },
    };
  }).pipe(Effect.orDie)
);
