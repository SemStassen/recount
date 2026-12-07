import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { AuthClient } from "#runtime/auth-client.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

import { withRevalidation } from "./with-revalidation.ts";

/** The signed-in session, or null. Revalidating keeps the current value, so routes stay mounted. */
export const sessionAtom = appAtomRuntime
  .atom(
    Effect.gen(function* () {
      const authClient = yield* AuthClient;

      const { data } = yield* authClient.use(
        async (client) => await client.getSession()
      );

      return data;
    })
  )
  .pipe(withRevalidation, Atom.keepAlive);
