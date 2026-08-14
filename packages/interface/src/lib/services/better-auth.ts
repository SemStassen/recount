import { createAuthClient } from "better-auth/client";
import { emailOTPClient } from "better-auth/client/plugins";
import { Effect, Context, Schema, Layer } from "effect";

import { env } from "#/env.ts";

const betterAuthClient = createAuthClient({
  baseURL: env.VITE_SERVER_URL,
  plugins: [emailOTPClient()],
});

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
          fn: (client: typeof betterAuthClient) => Promise<A>
        ): Effect.Effect<A, BetterAuthClientError> =>
          Effect.tryPromise({
            try: async () => await fn(betterAuthClient),
            catch: (cause) => new BetterAuthClientError({ cause }),
          })
      ),
    }),
  }
) {
  static readonly layer = Layer.effect(BetterAuthClient, BetterAuthClient.make);
}
