import { Effect, Option } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import { AuthClient, AuthClientError } from "#runtime/auth-client.ts";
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

      return Option.getOrThrow(Option.fromNullishOr(data));
    })
  )
  .pipe(withRevalidation);

export type SessionView = Atom.Success<typeof listSessionsQuery>[number];

export const revokeSessionRequest = Effect.fnUntraced(function* (
  token: string
) {
  const authClient = yield* AuthClient;
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  const { data } = yield* authClient.use(
    async (client) => await client.revokeSession({ token })
  );

  if (!Option.getOrThrow(Option.fromNullishOr(data)).status) {
    return yield* new AuthClientError({ cause: "Session is still active" });
  }

  atomRegistry.refresh(listSessionsQuery);

  return yield* Effect.void;
});

export const revokeOtherSessionsRequest = Effect.fnUntraced(function* () {
  const authClient = yield* AuthClient;
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  const { data } = yield* authClient.use(
    async (client) => await client.revokeOtherSessions()
  );

  if (!Option.getOrThrow(Option.fromNullishOr(data)).status) {
    return yield* new AuthClientError({
      cause: "Other sessions are still active",
    });
  }

  atomRegistry.refresh(listSessionsQuery);

  return yield* Effect.void;
});
