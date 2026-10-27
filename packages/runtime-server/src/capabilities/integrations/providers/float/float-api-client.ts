import { Context, Effect, Layer, Redacted, Schedule, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import type { ApiKeyCredentials } from "../api-key-credentials.ts";
import { ProviderError } from "../provider.ts";

/** Float caps a page at 200 records. */
const pageSize = 200;

const PageCount = Schema.NumberFromString.check(Schema.isInt());

/** @see https://developer.float.com/api_reference.html#Clients */
const FloatClient = Schema.Struct({
  client_id: Schema.Int,
  name: Schema.String,
});

/** @see https://developer.float.com/api_reference.html#Projects */
const FloatProject = Schema.Struct({
  project_id: Schema.Int,
  name: Schema.String,
  client_id: Schema.optional(Schema.NullOr(Schema.Int)),
  color: Schema.optional(Schema.NullOr(Schema.String)),
  notes: Schema.optional(Schema.NullOr(Schema.String)),
});

/**
 * Authentication, User-Agent, rate limits and paging:
 * @see https://developer.float.com/api_reference.html
 */
export class FloatApiClient extends Context.Service<FloatApiClient>()(
  "@recount/integrations/FloatApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      return (credentials: ApiKeyCredentials) => {
        const floatClient = httpClient.pipe(
          HttpClient.mapRequest((request) =>
            request.pipe(
              HttpClientRequest.prependUrl("https://api.float.com/v3"),
              HttpClientRequest.bearerToken(Redacted.value(credentials).apiKey),
              // Float rejects requests without an app name and a contact email.
              HttpClientRequest.setHeader(
                "User-Agent",
                "Recount (support@recount.dev)"
              ),
              HttpClientRequest.acceptJson
            )
          ),
          HttpClient.filterStatusOk,
          // Float allows 10 reads per second and answers 429 with Retry-After.
          HttpClient.retryTransient({
            schedule: Schedule.exponential("500 millis"),
            times: 3,
          })
        );

        const listAll = <A, I>(
          path: string,
          item: Schema.Codec<A, I>,
          filters: Record<string, string> = {}
        ) =>
          Effect.gen(function* () {
            const items: Array<A> = [];
            let page = 1;
            let pageCount = 1;

            do {
              const response = yield* floatClient.get(path, {
                urlParams: { ...filters, page, "per-page": pageSize },
              });

              items.push(
                ...(yield* HttpClientResponse.schemaBodyJson(
                  Schema.Array(item)
                )(response))
              );

              pageCount = yield* Schema.decodeUnknownEffect(PageCount)(
                response.headers["x-pagination-page-count"]
              );
              page += 1;
            } while (page <= pageCount);

            return items;
          }).pipe(
            Effect.mapError(
              (cause) => new ProviderError({ provider: "float", cause })
            ),
            Effect.withSpan("FloatApi.listAll", { attributes: { path } })
          );

        return {
          listClients: listAll("/clients", FloatClient),
          listActiveProjects: listAll("/projects", FloatProject, {
            active: "1",
          }),
        };
      };
    }),
  }
) {
  static readonly layer = Layer.effect(FloatApiClient, FloatApiClient.make);
}
