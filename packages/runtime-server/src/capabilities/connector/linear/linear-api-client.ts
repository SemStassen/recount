import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import type { LinearCredentials } from "@recount/domain/connector";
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

const GraphqlErrorItem = Schema.Struct({
  message: Schema.optional(Schema.String),
  extensions: Schema.optional(
    Schema.Struct({
      code: Schema.optional(Schema.String),
      type: Schema.optional(Schema.String),
    })
  ),
});

const graphqlResponse = <A, I>(data: Schema.Codec<A, I>) =>
  Schema.Struct({
    data: Schema.optional(Schema.NullOr(data)),
    errors: Schema.optional(Schema.Array(GraphqlErrorItem)),
  });

function isAuthGraphqlError(
  errors: ReadonlyArray<typeof GraphqlErrorItem.Type> | undefined
): boolean {
  return (
    errors?.some(
      ({ extensions }) =>
        extensions?.type === "authentication error" ||
        extensions?.type === "forbidden" ||
        extensions?.code === "AUTHENTICATION_ERROR"
    ) ?? false
  );
}

/** @see https://studio.apollographql.com/public/Linear-API/variant/current/home */
const LinearOrganization = Schema.Struct({
  id: Schema.String,
});

const LinearProject = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  color: Schema.String,
  description: Schema.String,
});

const LinearOrganizationResponse = Schema.Struct({
  organization: LinearOrganization,
});

const LinearProjectsResponse = Schema.Struct({
  projects: Schema.Struct({
    nodes: Schema.Array(LinearProject),
    pageInfo: Schema.Struct({
      hasNextPage: Schema.Boolean,
      endCursor: Schema.NullOr(Schema.String),
    }),
  }),
});

const organizationQuery = "query { organization { id } }";

interface ProjectsVariables {
  readonly after?: string | undefined;
}

interface GraphqlPayload {
  readonly query: string;
  readonly variables?: ProjectsVariables;
}

const projectsQuery = `
  query ($after: String) {
    projects(first: 50, after: $after, includeArchived: false) {
      nodes {
        id
        name
        color
        description
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

/**
 * Authentication with a personal API key and GraphQL queries:
 * @see https://linear.app/developers/graphql#personal-api-keys
 */
export class LinearApiClient extends Context.Service<LinearApiClient>()(
  "@recount/runtime-server/connector/LinearApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      return (credentials: LinearCredentials) => {
        const linearHttpClient = httpClient.pipe(
          HttpClient.mapRequest((request) =>
            request.pipe(
              HttpClientRequest.prependUrl("https://api.linear.app"),
              HttpClientRequest.setHeader(
                "Authorization",
                Redacted.value(credentials.secrets.apiKey)
              ),
              HttpClientRequest.acceptJson
            )
          ),
          // Linear reports GraphQL errors on HTTP 400 as well as 200.
          HttpClient.filterStatus(
            (status) => (status >= 200 && status < 300) || status === 400
          ),
          HttpClient.retryTransient({
            schedule: Schedule.exponential("500 millis"),
            times: 3,
          }),
          HttpClient.catch((error: HttpClientError.HttpClientError) => {
            if (
              error.response?.status === 401 ||
              error.response?.status === 403
            ) {
              return Effect.fail(
                new ProviderCredentialsRejectedError({ provider: "linear" })
              );
            }

            return Effect.die(error);
          })
        );

        const postGraphql = Effect.fnUntraced(function* <A, I>(
          data: Schema.Codec<A, I>,
          payload: GraphqlPayload
        ) {
          const request = yield* HttpClientRequest.post("/graphql").pipe(
            HttpClientRequest.bodyJson(payload),
            Effect.orDie
          );

          const response = yield* linearHttpClient.execute(request);

          const body = yield* HttpClientResponse.schemaBodyJson(
            graphqlResponse(data)
          )(response).pipe(Effect.orDie);

          if (isAuthGraphqlError(body.errors)) {
            return yield* new ProviderCredentialsRejectedError({
              provider: "linear",
            });
          }

          if (
            response.status === 400 ||
            (body.errors !== undefined && body.errors.length > 0) ||
            body.data == null
          ) {
            return yield* Effect.die(
              new Error(body.errors?.[0]?.message ?? "Linear GraphQL error")
            );
          }

          return body.data;
        });

        const firstPageVariables: ProjectsVariables = {};

        return {
          getOrganization: postGraphql(LinearOrganizationResponse, {
            query: organizationQuery,
          }).pipe(
            Effect.map(({ organization }) => organization),
            Effect.withSpan("LinearApi.getOrganization")
          ),
          listActiveProjects: Stream.paginate(firstPageVariables, (variables) =>
            postGraphql(LinearProjectsResponse, {
              query: projectsQuery,
              variables,
            }).pipe(
              Effect.map(
                ({ projects }) =>
                  [
                    projects.nodes,
                    projects.pageInfo.hasNextPage
                      ? Option.map(
                          Option.fromNullishOr(projects.pageInfo.endCursor),
                          (endCursor) => ({ after: endCursor })
                        )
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
