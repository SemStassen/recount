import { AuthenticationLinearError, LinearClient } from "@linear/sdk";
import type {
  LinearClientOptions,
  LinearGraphQLClientOptions,
} from "@linear/sdk";
import { Context, Effect, Layer, Redacted } from "effect";
import type { Cause } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { ProviderCredentialsRejectedError } from "../connector.ts";
import type { LinearCredentials } from "../provider-credentials.ts";

/**
 * Authentication with a personal API key, and the SDK:
 * @see https://linear.app/developers/graphql#personal-api-keys
 * @see https://linear.app/developers/sdk
 */
export class LinearApiClient extends Context.Service<LinearApiClient>()(
  "@recount/runtime-server/connector/LinearApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;
      const context = yield* Effect.context();

      return (credentials: LinearCredentials) => {
        // LinearClient passes `fetch` on to its LinearGraphQLClient, but LinearClientOptions leaves it out.
        const options: LinearClientOptions &
          Pick<LinearGraphQLClientOptions, "fetch"> = {
          apiKey: Redacted.value(credentials.secrets.apiKey),
          // The SDK sends its requests through the HttpClient that every other connector uses.
          fetch: async (url, init) =>
            await Effect.runPromiseWith(context)(
              httpClient
                .execute(HttpClientRequest.fromWeb(new Request(url, init)))
                .pipe(
                  Effect.flatMap((response) =>
                    Effect.fromOption(HttpClientResponse.toWeb(response))
                  )
                )
            ),
        };

        const linearClient = new LinearClient(options);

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
      };
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
