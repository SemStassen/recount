import { LinearSdk } from "@linear/sdk";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import type { LinearCredentials } from "@recount/domain/connector";
import { Context, Effect, Layer, Redacted, Schedule, Schema } from "effect";
import type { Cause } from "effect";
import type { HttpClientError } from "effect/http";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

const GraphqlResponse = Schema.Struct({
  data: Schema.optional(Schema.Unknown),
  errors: Schema.optional(
    Schema.Array(
      Schema.Struct({
        message: Schema.optional(Schema.String),
        extensions: Schema.optional(
          Schema.Struct({
            code: Schema.optional(Schema.String),
            type: Schema.optional(Schema.String),
          })
        ),
      })
    )
  ),
});

function isAuthGraphqlError(
  errors: (typeof GraphqlResponse.Type)["errors"]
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

        return {
          use: Effect.fn("LinearApi.use")(function* <A>(
            fn: (client: LinearSdk) => Promise<A>
          ): Effect.fn.Return<A, ProviderCredentialsRejectedError> {
            const runPromise = Effect.runPromiseWith(yield* Effect.context());

            const linearClient = new LinearSdk(async (doc, variables) => {
              const data = await runPromise(
                Effect.gen(function* () {
                  const request = yield* HttpClientRequest.post(
                    "/graphql"
                  ).pipe(
                    HttpClientRequest.bodyJson({ query: doc, variables }),
                    Effect.orDie
                  );

                  const response = yield* linearHttpClient.execute(request);

                  const body = yield* HttpClientResponse.schemaBodyJson(
                    GraphqlResponse
                  )(response).pipe(Effect.orDie);

                  if (isAuthGraphqlError(body.errors)) {
                    return yield* new ProviderCredentialsRejectedError({
                      provider: "linear",
                    });
                  }

                  if (
                    response.status === 400 ||
                    (body.errors !== undefined && body.errors.length > 0)
                  ) {
                    return yield* Effect.die(
                      new Error(
                        body.errors?.[0]?.message ?? "Linear GraphQL error"
                      )
                    );
                  }

                  return body.data;
                })
              );

              // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- SAFETY: LinearSdk expects the raw GraphQL data object matching its generated document; callers decode domain values via Schema.
              return data as never;
            });

            return yield* Effect.tryPromise(
              async () => await fn(linearClient)
            ).pipe(
              Effect.catchIf(
                (error: Cause.UnknownError) =>
                  Schema.is(ProviderCredentialsRejectedError)(error.cause),
                () =>
                  Effect.fail(
                    new ProviderCredentialsRejectedError({
                      provider: "linear",
                    })
                  ),
                Effect.die
              )
            );
          }),
        };
      };
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
