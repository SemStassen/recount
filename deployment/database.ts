import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";

import { LocalDatabase } from "./local-database.ts";
import { NeonDatabase } from "./neon-database.ts";
import { deployment } from "./stage.ts";

export const Hyperdrive = Cloudflare.Hyperdrive.Connection(
  "hyperdrive",
  Effect.gen(function* () {
    const target = yield* deployment;

    if (target.stage === "local") {
      const origin = yield* LocalDatabase;

      return {
        origin,
        dev: origin,
        caching: { disabled: true },
      };
    }

    const { branch } = yield* NeonDatabase;

    return {
      origin: branch.origin,
      caching: { disabled: true },
    };
  }).pipe(Effect.orDie)
);
