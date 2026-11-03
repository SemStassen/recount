import { Context, Effect, Layer, Redacted, Schedule, Schema } from "effect";
import {
  HttpClient,
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

import type { ImportSourceCredentials } from "../provider-credentials.ts";
import { ProviderCredentialsRejectedError } from "../provider.ts";

const SignInResponse = Schema.Struct({ token: Schema.NonEmptyString });

const EarlyActivity = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  color: Schema.String,
});

/** Early lists archived activities apart, so `activities` holds only the active ones. */
const ActivitiesResponse = Schema.Struct({
  activities: Schema.Array(EarlyActivity),
});

/**
 * Early signs in with an API key and secret and answers with a token for the
 * other requests. Lists are not paged.
 * @see https://developers.early.app/
 */
export class EarlyApiClient extends Context.Service<EarlyApiClient>()(
  "@recount/runtime-server/integrations/EarlyApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      return (credentials: typeof ImportSourceCredentials.cases.early.Type) => {
        const earlyClient = httpClient.pipe(
          HttpClient.mapRequest((request) =>
            request.pipe(
              HttpClientRequest.prependUrl("https://api.early.app/api/v4"),
              HttpClientRequest.acceptJson
            )
          ),
          HttpClient.filterStatusOk,
          HttpClient.retryTransient({
            schedule: Schedule.exponential("500 millis"),
            times: 3,
          })
        );

        return {
          listActiveActivities: Effect.gen(function* () {
            const signIn = yield* earlyClient.execute(
              HttpClientRequest.post("/developer/sign-in").pipe(
                HttpClientRequest.bodyJsonUnsafe({
                  apiKey: Redacted.value(credentials.apiKey),
                  apiSecret: Redacted.value(credentials.apiSecret),
                })
              )
            );

            const { token } =
              yield* HttpClientResponse.schemaBodyJson(SignInResponse)(signIn);

            const response = yield* earlyClient.execute(
              HttpClientRequest.get("/activities").pipe(
                HttpClientRequest.bearerToken(token)
              )
            );

            const { activities } =
              yield* HttpClientResponse.schemaBodyJson(ActivitiesResponse)(
                response
              );

            return activities;
          }).pipe(
            Effect.catchIf(
              (error) =>
                HttpClientError.isHttpClientError(error) &&
                (error.response?.status === 401 ||
                  error.response?.status === 403),
              () =>
                Effect.fail(
                  new ProviderCredentialsRejectedError({ provider: "early" })
                ),
              Effect.die
            ),
            Effect.withSpan("EarlyApi.listActiveActivities")
          ),
        };
      };
    }),
  }
) {
  static readonly layer = Layer.effect(EarlyApiClient, EarlyApiClient.make);
}
