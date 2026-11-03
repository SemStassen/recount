import { Context, Effect, Layer, Redacted, Schedule, Schema } from "effect";
import type { HttpClientError } from "effect/http";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import type { TogglCredentials } from "../provider-credentials.ts";
import { ProviderCredentialsRejectedError } from "../provider.ts";

/** @see https://engineering.toggl.com/docs/track/api/clients */
const TogglClient = Schema.Struct({
  id: Schema.Int,
  name: Schema.String,
});

/** @see https://engineering.toggl.com/docs/track/api/projects */
const TogglProject = Schema.Struct({
  id: Schema.Int,
  name: Schema.String,
  client_id: Schema.optional(Schema.NullOr(Schema.Int)),
  color: Schema.optional(Schema.NullOr(Schema.String)),
});

/**
 * Authentication and rate limits:
 * @see https://engineering.toggl.com/docs/track/
 */
export class TogglApiClient extends Context.Service<TogglApiClient>()(
  "@recount/runtime-server/integrations/TogglApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      return (credentials: TogglCredentials) => {
        const togglClient = httpClient.pipe(
          HttpClient.mapRequest((request) =>
            request.pipe(
              HttpClientRequest.prependUrl(
                "https://api.track.toggl.com/api/v9"
              ),
              // Toggl takes the API token as user name and the literal `api_token` as password.
              HttpClientRequest.basicAuth(
                Redacted.value(credentials.secrets.apiKey),
                "api_token"
              ),
              HttpClientRequest.acceptJson
            )
          ),
          HttpClient.filterStatusOk,
          // Toggl allows about one request per second and answers 429 above that.
          HttpClient.retryTransient({
            schedule: Schedule.exponential("1 second"),
            times: 3,
          }),
          // Toggl answers 403 to a rejected token, and 401 without one. Every
          // other failure is a defect.
          HttpClient.catch((error: HttpClientError.HttpClientError) =>
            error.response?.status === 401 || error.response?.status === 403
              ? Effect.fail(
                  new ProviderCredentialsRejectedError({ provider: "toggl" })
                )
              : Effect.die(error)
          )
        );

        // The /me lists cover every Toggl workspace of the user and are not paged.
        const list = Effect.fn("TogglApi.list")(function* <A, I>(
          path: string,
          item: Schema.Codec<A, I>
        ) {
          const response = yield* togglClient.get(path);

          // Toggl answers `null` instead of an empty list.
          const items = yield* HttpClientResponse.schemaBodyJson(
            Schema.NullOr(Schema.Array(item))
          )(response).pipe(Effect.orDie);

          return items ?? [];
        });

        return {
          listClients: list("/me/clients", TogglClient),
          // Without `include_archived`, Toggl lists only active projects.
          listActiveProjects: list("/me/projects", TogglProject),
        };
      };
    }),
  }
) {
  static readonly layer = Layer.effect(TogglApiClient, TogglApiClient.make);
}
