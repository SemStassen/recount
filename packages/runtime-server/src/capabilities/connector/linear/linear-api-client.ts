import {
  AuthenticationLinearError,
  GraphQLClientError,
  LinearError,
  LinearGraphQLClient,
  LinearSdk,
  parseLinearError,
} from "@linear/sdk";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import type { LinearCredentials } from "@recount/domain/connector";
import { Context, Effect, Layer, Predicate, Redacted } from "effect";
import type { Cause } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";

const linearApiUrl = "https://api.linear.app/graphql";

function toWebHeaders(headers: RequestInit["headers"]): Headers {
  const result = new Headers();

  if (headers === undefined) {
    return result;
  }

  for (const [key, value] of new Headers(headers)) {
    result.set(key, value);
  }

  return result;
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
      const services = yield* Effect.context<HttpClient.HttpClient>();
      const runPromise = Effect.runPromiseWith(services);

      const effectFetch = async (
        url: string,
        init: RequestInit
      ): Promise<Response> => {
        const headers = toWebHeaders(init.headers);

        let request = HttpClientRequest.post(url).pipe(
          HttpClientRequest.setHeaders(headers)
        );

        if (Predicate.isString(init.body)) {
          request = HttpClientRequest.bodyText(
            request,
            init.body,
            headers.get("content-type") ?? undefined
          );
        }

        const { body, status, responseHeaders } = await runPromise(
          HttpClient.execute(request).pipe(
            Effect.flatMap((response) =>
              response.arrayBuffer.pipe(
                Effect.map((bytes) => ({
                  body: bytes.byteLength === 0 ? null : bytes,
                  status: response.status,
                  responseHeaders: new Headers(
                    Object.entries(response.headers)
                  ),
                }))
              )
            )
          )
        );

        return new Response(body, { status, headers: responseHeaders });
      };

      return (credentials: LinearCredentials) => {
        const graphqlClient = new LinearGraphQLClient(linearApiUrl, {
          headers: {
            Authorization: Redacted.value(credentials.secrets.apiKey),
          },
          fetch: effectFetch,
        });

        const linearClient = new LinearSdk(async (doc, vars) => {
          try {
            return await graphqlClient.request(doc, vars);
          } catch (error) {
            if (
              error instanceof GraphQLClientError ||
              error instanceof LinearError
            ) {
              throw parseLinearError(error);
            }

            throw error;
          }
        });

        return {
          use: Effect.fn("LinearApi.use")(
            <A>(
              fn: (client: LinearSdk) => Promise<A>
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
      };
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
