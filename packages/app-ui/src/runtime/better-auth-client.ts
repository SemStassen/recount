import type { BetterFetchResponse } from "better-auth/react";
import { Effect, Context, Layer, Predicate } from "effect";

import { authClient } from "./auth-client.ts";
import { BetterAuthClientError } from "./better-auth-client-error.ts";

export class BetterAuthClient extends Context.Service<BetterAuthClient>()(
  "@recount/BetterAuthClient",
  {
    make: Effect.succeed({
      use: Effect.fn("BetterAuthClient.use")(
        <A extends BetterFetchResponse<unknown>>(
          fn: (client: typeof authClient) => Promise<A>
        ): Effect.Effect<A, BetterAuthClientError> =>
          Effect.gen(function* () {
            const response = yield* Effect.tryPromise({
              try: async () => await fn(authClient),
              catch: (cause) => new BetterAuthClientError({ cause }),
            });

            if (response.error !== null) {
              const { error } = response;

              return yield* new BetterAuthClientError({
                code:
                  Predicate.hasProperty(error, "code") &&
                  Predicate.isString(error.code)
                    ? error.code
                    : undefined,
                status: error.status,
                cause: error,
              });
            }

            return response;
          })
      ),
    }),
  }
) {
  static readonly layer = Layer.effect(BetterAuthClient, BetterAuthClient.make);
}
