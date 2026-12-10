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

      return Option.getOrThrow(Option.fromNullishOr(data));
    })
  )
  .pipe(Atom.setIdleTTL("30 seconds"), withRevalidation);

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
