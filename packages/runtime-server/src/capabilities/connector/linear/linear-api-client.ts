import {
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
  Stream,
} from "effect";
import type { HttpClientError } from "effect/http";
import {
  HttpBody,
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

import { ProviderCredentialsRejectedError } from "../connector.ts";
import type { LinearCredentials } from "../provider-credentials.ts";

/** Linear caps a page at 250 nodes. */
const pageSize = 250;

const LinearProject = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  color: Schema.String,
  description: Schema.String,
});

/**
 * Authentication with a personal API key, errors and paging:
 * @see https://linear.app/developers/graphql#personal-api-keys
 * @see https://linear.app/developers/pagination
 */
export class LinearApiClient extends Context.Service<LinearApiClient>()(
  "@recount/runtime-server/connector/LinearApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      return (credentials: LinearCredentials) => {
        const linearClient = httpClient.pipe(
          HttpClient.mapRequest((request) =>
            request.pipe(
              HttpClientRequest.prependUrl("https://api.linear.app"),
              // A personal API key goes in the header without a `Bearer` prefix.
              HttpClientRequest.setHeader(
                "Authorization",
                Redacted.value(credentials.secrets.apiKey)
              ),
              HttpClientRequest.acceptJson
            )
          ),
          HttpClient.filterStatusOk,
          // Linear answers a rejected key with a 4xx and an `authentication error`.
          // Every other failure is a defect.
          HttpClient.catch((error: HttpClientError.HttpClientError) =>
            Effect.gen(function* () {
              const body = yield* Effect.fromNullishOr(error.response).pipe(
                Effect.flatMap(
                  HttpClientResponse.schemaBodyJson(
                    Schema.Struct({
                      errors: Schema.Array(
                        Schema.Struct({
                          extensions: Schema.Struct({ type: Schema.String }),
                        })
                      ),
                    })
                  )
                ),
                Effect.option
              );

              if (
                Option.exists(body, ({ errors }) =>
                  errors.some(
                    ({ extensions }) =>
                      extensions.type === "authentication error"
                  )
                )
              ) {
                return yield* new ProviderCredentialsRejectedError({
                  provider: "linear",
                });
              }

              return yield* Effect.die(error);
            })
          )
        );

        const query = Effect.fnUntraced(function* <A, I>(
          document: string,
          variables: Readonly<Record<string, string | number | null>>,
          data: Schema.Codec<A, I>
        ) {
          const response = yield* linearClient.post("/graphql", {
            body: HttpBody.jsonUnsafe({ query: document, variables }),
          });

          const body = yield* HttpClientResponse.schemaBodyJson(
            Schema.Struct({ data })
          )(response).pipe(Effect.orDie);

          return body.data;
        });

        return {
          getOrganizationId: query(
            "query { organization { id } }",
            {},
            Schema.Struct({
              organization: Schema.Struct({ id: Schema.String }),
            })
          ).pipe(
            Effect.map((data) => data.organization.id),
            Effect.withSpan("LinearApi.getOrganizationId")
          ),
          listActiveProjects: Stream.paginate(null, (after: string | null) =>
            query(
              `query ($first: Int!, $after: String) {
                projects(first: $first, after: $after, includeArchived: false) {
                  nodes { id name color description }
                  pageInfo { hasNextPage endCursor }
                }
              }`,
              { first: pageSize, after },
              Schema.Struct({
                projects: Schema.Struct({
                  nodes: Schema.Array(LinearProject),
                  pageInfo: Schema.Struct({
                    hasNextPage: Schema.Boolean,
                    endCursor: Schema.NullOr(Schema.String),
                  }),
                }),
              })
            ).pipe(
              Effect.map(
                ({ projects: { nodes, pageInfo } }) =>
                  [
                    nodes,
                    pageInfo.hasNextPage
                      ? Option.some(pageInfo.endCursor)
                      : Option.none(),
                  ] as const
              )
            )
          ).pipe(
            Stream.runCollect,
            Effect.withSpan("LinearApi.listActiveProjects")
          ),
        };
      };
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
