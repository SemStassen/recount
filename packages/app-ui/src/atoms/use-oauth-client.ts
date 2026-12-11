import { useAtomValue } from "@effect/atom-react";
import { Effect } from "effect";
import { Atom, AsyncResult } from "effect/reactivity";

import { AuthClient } from "#runtime/auth-client.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

import { withRevalidation } from "./with-revalidation.ts";

const getOauthClientQuery = Atom.family((clientId: string) =>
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

        return data;
      })
    )
    .pipe(withRevalidation)
);

export function useOauthClient(clientId: string) {
  return useAtomValue(getOauthClientQuery(clientId), AsyncResult.value);
}
