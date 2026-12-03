import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { BetterAuthClient } from "#runtime/better-auth-client.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

import { withRevalidation } from "./with-revalidation.ts";

/** The signed-in session, or null. Revalidating keeps the current value, so routes stay mounted. */
export const sessionAtom = appAtomRuntime
  .atom(
    Effect.gen(function* () {
      const betterAuthClient = yield* BetterAuthClient;

      const { data } = yield* betterAuthClient.use(
        async (client) => await client.getSession()
      );

      return data;
    })
  )
  .pipe(withRevalidation, Atom.keepAlive);
