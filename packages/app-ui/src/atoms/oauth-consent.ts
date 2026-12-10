import { Effect, Option } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import { AuthClient } from "#runtime/auth-client.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

import { withRevalidation } from "./with-revalidation.ts";

export const listOauthConsentsQuery = appAtomRuntime
  .atom(
    Effect.gen(function* () {
      const authClient = yield* AuthClient;

      const { data } = yield* authClient.use(
        async (client) => await client.oauth2.getConsents()
      );

      return yield* Effect.forEach(
        Option.getOrThrow(Option.fromNullishOr(data)),
        (consent) =>
          authClient
            .use(
              async (client) =>
                await client.oauth2.publicClient({
                  query: { client_id: consent.clientId },
                })
            )
            .pipe(
              Effect.option,
              Effect.map((metadata) => ({
                ...consent,
                clientName: Option.getOrNull(metadata)?.data?.client_name,
                clientIcon: Option.getOrNull(metadata)?.data?.logo_uri,
              }))
            ),
        { concurrency: 4 }
      );
    })
  )
  .pipe(Atom.setIdleTTL("30 seconds"), withRevalidation);

export type OauthConsentView = Atom.Success<
  typeof listOauthConsentsQuery
>[number];

export const revokeOauthConsentRequest = Effect.fnUntraced(function* (
  id: string
) {
  const authClient = yield* AuthClient;
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  yield* authClient.use(
    async (client) =>
      await client.$fetch("/oauth2/revoke-consent", {
        method: "POST",
        body: { id },
      })
  );

  atomRegistry.refresh(listOauthConsentsQuery);
});
