import {
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Schedule,
  Schema,
  Stream,
} from "effect";
import type { HttpClientError } from "effect/http";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import type { TogglCredentials } from "../provider-credentials.ts";
import { ProviderCredentialsRejectedError } from "../provider.ts";

/** Toggl caps a page of projects at 200. */
const pageSize = 200;

/** @see https://engineering.toggl.com/docs/track/api/me */
const TogglMe = Schema.Struct({ default_workspace_id: Schema.Int });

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

/** Toggl answers `null` instead of an empty list. */
const decodeList =
  <A, I>(item: Schema.Codec<A, I>) =>
  (response: HttpClientResponse.HttpClientResponse) =>
    HttpClientResponse.schemaBodyJson(Schema.NullOr(Schema.Array(item)))(
      response
    ).pipe(
      Effect.orDie,
      Effect.map((items) => items ?? [])
    );

/**
 * Authentication and rate limits:
 * @see https://engineering.toggl.com/docs/track/
 */
export class TogglApiClient extends Context.Service<TogglApiClient>()(
  "@recount/runtime-server/integrations/TogglApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      /** Opens the user's default Toggl workspace, which also checks the token. */
      return Effect.fn("TogglApi.open")(function* (
        credentials: TogglCredentials
      ) {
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

        const meResponse = yield* togglClient.get("/me");

        const me = yield* HttpClientResponse.schemaBodyJson(TogglMe)(
          meResponse
        ).pipe(Effect.orDie);

        const workspaceId = me.default_workspace_id;

        return {
          workspaceId,
          // Without `status`, Toggl lists only active clients. Clients are not paged.
          listActiveClients: togglClient
            .get(`/workspaces/${workspaceId}/clients`)
            .pipe(
              Effect.flatMap(decodeList(TogglClient)),
              Effect.withSpan("TogglApi.listActiveClients")
            ),
          listActiveProjects: Stream.paginate(1, (page) =>
            togglClient
              .get(`/workspaces/${workspaceId}/projects`, {
                urlParams: { active: true, page, per_page: pageSize },
              })
              .pipe(
                Effect.flatMap(decodeList(TogglProject)),
                // Toggl sends no page count, so a short page is the last one.
                Effect.map(
                  (projects) =>
                    [
                      projects,
                      projects.length < pageSize
                        ? Option.none()
                        : Option.some(page + 1),
                    ] as const
                )
              )
          ).pipe(
            Stream.runCollect,
            Effect.withSpan("TogglApi.listActiveProjects")
          ),
        };
      });
    }),
  }
) {
  static readonly layer = Layer.effect(TogglApiClient, TogglApiClient.make);
}
