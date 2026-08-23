import { Effect, Context, Schema, Layer } from "effect";

import { authClient } from "#/auth/client.ts";

export class BetterAuthClientError extends Schema.TaggedError<BetterAuthClientError>()(
  "BetterAuthClientError",
  {
    cause: Schema.Unknown,
  }
) {}

export class BetterAuthClient extends Context.Service<BetterAuthClient>()(
  "@recount/BetterAuthClient",
  {
    make: Effect.succeed({
      use: Effect.fn("BetterAuthClient.use")(
        <A>(
          fn: (client: typeof authClient) => Promise<A>
        ): Effect.Effect<A, BetterAuthClientError> =>
          Effect.tryPromise({
            try: async () => await fn(authClient),
            catch: (cause) => new BetterAuthClientError({ cause }),
          })
      ),
    }),
  }
) {
  static readonly layer = Layer.effect(BetterAuthClient, BetterAuthClient.make);
}
