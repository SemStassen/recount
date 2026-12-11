import { Effect } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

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

export const listSessionsQuery = appAtomRuntime
  .atom(
    Effect.gen(function* () {
      const authClient = yield* AuthClient;

      const { data } = yield* authClient.use(
        async (client) => await client.listSessions()
      );

      return data;
    })
  )
  .pipe(withRevalidation);

export type SessionView = Atom.Success<typeof listSessionsQuery>[number];

export const revokeSessionRequest = Effect.fnUntraced(function* (
  token: string
) {
  const authClient = yield* AuthClient;
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  yield* authClient.use(
    async (client) => await client.revokeSession({ token })
  );

  atomRegistry.refresh(listSessionsQuery);
});

export const revokeOtherSessionsRequest = Effect.fnUntraced(function* () {
  const authClient = yield* AuthClient;
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  yield* authClient.use(async (client) => await client.revokeOtherSessions());

  atomRegistry.refresh(listSessionsQuery);
});
