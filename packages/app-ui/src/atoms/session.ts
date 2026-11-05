import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { appAtomRuntime } from "#runtime/atom-runtime.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";

import { withRevalidation } from "./revalidation.ts";

const betterAuthAtomRuntime = appAtomRuntime(BetterAuthClient.layer);

/** The signed-in session, or null. Revalidating keeps the current value, so routes stay mounted. */
export const sessionAtom = betterAuthAtomRuntime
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

/** A new account has an empty name until user setup saves one. */
export function isProfileComplete(user: { readonly name: string }): boolean {
  return user.name !== "";
}
