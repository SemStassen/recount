import { LinearClient } from "@linear/sdk";
import { Context, Effect, Layer, Redacted } from "effect";

import type { ApiKeyCredentials } from "../api-key-credentials.ts";
import { ProviderError } from "../provider.ts";

export class LinearApiClient extends Context.Service<LinearApiClient>()(
  "@recount/integrations/LinearApiClient",
  {
    make: Effect.succeed((credentials: ApiKeyCredentials) => {
      const linearClient = new LinearClient({
        apiKey: Redacted.value(credentials).apiKey,
      });

      return {
        use: Effect.fn("LinearApi.use")(
          <A>(
            fn: (client: typeof linearClient) => Promise<A>
          ): Effect.Effect<A, ProviderError> =>
            Effect.tryPromise({
              try: async () => await fn(linearClient),
              catch: (cause) =>
                new ProviderError({ provider: "linear", cause }),
            })
        ),
      };
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
