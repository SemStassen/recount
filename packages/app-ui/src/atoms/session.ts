import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { BetterAuthClient } from "#runtime/better-auth-client.ts";

import { revalidated } from "./revalidation.ts";

const betterAuthAtomRuntime = Atom.runtime(BetterAuthClient.layer);

/** The signed-in session, or null. Revalidating keeps the current value, so routes stay mounted. */
export const sessionAtom = betterAuthAtomRuntime
  .atom(
    Effect.gen(function* () {
      const auth = yield* BetterAuthClient;

      const { data } = yield* auth.use(
        async (client) => await client.getSession()
      );

      return data;
    })
  )
  .pipe(revalidated, Atom.keepAlive);
