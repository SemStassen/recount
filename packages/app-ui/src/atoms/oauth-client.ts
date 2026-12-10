import { Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { AuthClient } from "#runtime/auth-client.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

import { withRevalidation } from "./with-revalidation.ts";

export const getOauthClientQuery = Atom.family((clientId: string) =>
  appAtomRuntime
    .atom(
      Effect.gen(function* () {
        const authClient = yield* AuthClient;

        const { data } = yield* authClient.use(
          async (client) =>
            await client.oauth2.publicClient({
              query: { client_id: clientId },
            })
        );

        return Option.getOrThrow(Option.fromNullishOr(data));
      })
    )
    .pipe(withRevalidation)
);
