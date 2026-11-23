import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import { Context, Effect, Layer, Redacted, Schedule, Schema } from "effect";
import type { HttpClientError } from "effect/http";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import type { EarlyCredentials } from "../provider-credentials.ts";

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
  "@recount/runtime-server/connector/EarlyApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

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
        }),
        // Early answers 401 or 403 to a rejected key pair or token. Every
        // other failure is a defect.
        HttpClient.catch((error: HttpClientError.HttpClientError) => {
          if (
            error.response?.status === 401 ||
            error.response?.status === 403
          ) {
            return Effect.fail(
              new ProviderCredentialsRejectedError({ provider: "early" })
            );
          }

          return Effect.die(error);
        })
      );

      /** Signs in once for the scope, and signs the token out when the scope closes. */
      return Effect.fn("EarlyApi.signIn")(function* (
        credentials: EarlyCredentials
      ) {
        const token = yield* Effect.acquireRelease(
          Effect.gen(function* () {
            const response = yield* earlyClient.execute(
              HttpClientRequest.post("/developer/sign-in").pipe(
                HttpClientRequest.bodyJsonUnsafe({
                  apiKey: Redacted.value(credentials.secrets.apiKey),
                  apiSecret: Redacted.value(credentials.secrets.apiSecret),
                })
              )
            );

            const signIn = yield* HttpClientResponse.schemaBodyJson(
              SignInResponse
            )(response).pipe(Effect.orDie);

            return signIn.token;
          }),
          (signedInToken) =>
            earlyClient
              .execute(
                HttpClientRequest.post("/developer/logout").pipe(
                  HttpClientRequest.bearerToken(signedInToken)
                )
              )
              .pipe(Effect.ignoreCause({ log: true }))
        );

        return {
          listActiveActivities: Effect.gen(function* () {
            const response = yield* earlyClient.execute(
              HttpClientRequest.get("/activities").pipe(
                HttpClientRequest.bearerToken(token)
              )
            );

            const { activities } = yield* HttpClientResponse.schemaBodyJson(
              ActivitiesResponse
            )(response).pipe(Effect.orDie);

            return activities;
          }),
        };
      });
    }),
  }
) {
  static readonly layer = Layer.effect(EarlyApiClient, EarlyApiClient.make);
}
