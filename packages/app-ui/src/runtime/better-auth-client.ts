import type { BetterFetchResponse } from "better-auth/react";
import { Effect, Context, Schema, Layer } from "effect";

import { authClient } from "./auth-client.ts";

export class BetterAuthClientError extends Schema.TaggedError<BetterAuthClientError>()(
  "BetterAuthClientError",
  {
    code: Schema.optional(Schema.String),
    cause: Schema.Unknown,
  }
) {}

export class BetterAuthClient extends Context.Service<BetterAuthClient>()(
  "@recount/app-ui/BetterAuthClient",
  {
    make: Effect.succeed({
      use: Effect.fn("BetterAuthClient.use")(
        <A extends BetterFetchResponse<unknown, { code?: string | undefined }>>(
          fn: (client: typeof authClient) => Promise<A>
        ): Effect.Effect<A, BetterAuthClientError> =>
          Effect.gen(function* () {
            const response = yield* Effect.tryPromise({
              try: async () => await fn(authClient),
              catch: (cause) => BetterAuthClientError.make({ cause }),
            });

            if (response.error !== null) {
              return yield* BetterAuthClientError.make({
                code: response.error.code,
                cause: response.error,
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
