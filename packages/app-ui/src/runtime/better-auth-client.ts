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

export class BetterAuthTransportError extends Schema.TaggedError<BetterAuthTransportError>()(
  "BetterAuthTransportError",
  { cause: Schema.Unknown }
) {}

export class BetterAuthClient extends Context.Service<BetterAuthClient>()(
  "@recount/app-ui/BetterAuthClient",
  {
    make: Effect.succeed({
      use: Effect.fn("BetterAuthClient.use")(
        <A extends BetterFetchResponse<unknown, { code?: string | undefined }>>(
          fn: (client: typeof authClient) => Promise<A>
        ): Effect.Effect<A, BetterAuthClientError | BetterAuthTransportError> =>
          Effect.gen(function* () {
            // Better Fetch resolves error responses too, so a rejection means no response arrived.
            const response = yield* Effect.tryPromise({
              try: async () => await fn(authClient),
              catch: (cause) => new BetterAuthTransportError({ cause }),
            });

            if (response.error !== null) {
              return yield* new BetterAuthClientError({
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
