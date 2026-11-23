import { AuthenticationLinearError, LinearClient } from "@linear/sdk";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import { Context, Effect, Layer, Redacted } from "effect";
import type { Cause } from "effect";

import type { LinearCredentials } from "../provider-credentials.ts";

/**
 * Authentication with a personal API key, and the SDK:
 * @see https://linear.app/developers/graphql#personal-api-keys
 * @see https://linear.app/developers/sdk
 */
export class LinearApiClient extends Context.Service<LinearApiClient>()(
  "@recount/runtime-server/connector/LinearApiClient",
  {
    make: Effect.succeed((credentials: LinearCredentials) => {
      const linearClient = new LinearClient({
        apiKey: Redacted.value(credentials.secrets.apiKey),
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
                    new ProviderCredentialsRejectedError({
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
