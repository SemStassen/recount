import { AuthenticationLinearError, LinearClient } from "@linear/sdk";
import type { ApiKeyCredentialsValue } from "@recount/domain/integrations";
import { Context, Effect, Layer, Redacted } from "effect";
import type { Cause } from "effect";

import { ProviderCredentialsRejectedError } from "../provider.ts";

export class LinearApiClient extends Context.Service<LinearApiClient>()(
  "@recount/runtime-server/integrations/LinearApiClient",
  {
    make: Effect.succeed(
      (credentials: Redacted.Redacted<typeof ApiKeyCredentialsValue.Type>) => {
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
                      new ProviderCredentialsRejectedError({
                        provider: "linear",
                      })
                    ),
                  Effect.die
                )
              )
          ),
        };
      }
    ),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
