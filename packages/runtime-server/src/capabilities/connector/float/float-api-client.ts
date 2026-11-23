import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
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

import type { FloatCredentials } from "../provider-credentials.ts";

/**
 * Float caps a page at 200 records.
 * @see https://developer.float.com/api_reference.html
 */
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
  "@recount/runtime-server/connector/FloatApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      return (credentials: FloatCredentials) => {
        const floatClient = httpClient.pipe(
          HttpClient.mapRequest((request) =>
            request.pipe(
              HttpClientRequest.prependUrl("https://api.float.com/v3"),
              HttpClientRequest.bearerToken(
                Redacted.value(credentials.secrets.apiKey)
              ),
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
          }),
          // Float answers 401 or 403 to a rejected key. Every other failure
          // is a defect.
          HttpClient.catch((error: HttpClientError.HttpClientError) => {
            if (
              error.response?.status === 401 ||
              error.response?.status === 403
            ) {
              return Effect.fail(
                new ProviderCredentialsRejectedError({ provider: "float" })
              );
            }

            return Effect.die(error);
          })
        );

        const listAll = <A, I>(
          request: HttpClientRequest.HttpClientRequest,
          item: Schema.Codec<A, I>
        ) =>
          Stream.paginate(1, (page) =>
            Effect.gen(function* () {
              const response = yield* floatClient.execute(
                HttpClientRequest.appendUrlParams(request, {
                  page,
                  "per-page": pageSize,
                })
              );

              const items = yield* HttpClientResponse.schemaBodyJson(
                Schema.Array(item)
              )(response).pipe(Effect.orDie);

              const pageCount = yield* Schema.decodeUnknownEffect(PageCount)(
                response.headers["x-pagination-page-count"]
              ).pipe(Effect.orDie);

              return [
                items,
                page < pageCount ? Option.some(page + 1) : Option.none(),
              ] as const;
            })
          ).pipe(
            Stream.runCollect,
            Effect.withSpan("FloatApi.listAll", {
              attributes: { url: request.url },
            })
          );

        return {
          listClients: listAll(HttpClientRequest.get("/clients"), FloatClient),
          listActiveProjects: listAll(
            HttpClientRequest.get("/projects", { urlParams: { active: 1 } }),
            FloatProject
          ),
        };
      };
    }),
  }
) {
  static readonly layer = Layer.effect(FloatApiClient, FloatApiClient.make);
}
