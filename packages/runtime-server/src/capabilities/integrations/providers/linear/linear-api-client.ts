import { AuthenticationLinearError, LinearClient } from "@linear/sdk";
import { Context, Effect, Layer, Redacted } from "effect";
import type { Cause } from "effect";

import type { ApiKeyCredentials } from "../api-key-credentials.ts";
import { ProviderCredentialsRejectedError } from "../provider.ts";

export class LinearApiClient extends Context.Service<LinearApiClient>()(
  "@recount/runtime-server/integrations/LinearApiClient",
  {
    make: Effect.succeed((credentials: ApiKeyCredentials) => {
      const linearClient = new LinearClient({
        apiKey: Redacted.value(credentials).apiKey,
      });

      return {
        use: Effect.fn("LinearApi.use")(
          <A>(
            fn: (client: typeof linearClient) => Promise<A>
          ): Effect.Effect<A, ProviderCredentialsRejectedError> =>
            Effect.tryPromise(async () => await fn(linearClient)).pipe(
              Effect.catchIf(
                (error: Cause.UnknownError) =>
                  error.cause instanceof AuthenticationLinearError,
                () =>
                  Effect.fail(
                    ProviderCredentialsRejectedError.make({
                      provider: "linear",
                    })
                  ),
                Effect.die
              )
            )
        ),
      };
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
