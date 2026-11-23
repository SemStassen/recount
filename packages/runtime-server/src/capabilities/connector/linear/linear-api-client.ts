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

const requestByMethod: ReadonlyMap<
  string,
  (url: string) => HttpClientRequest.HttpClientRequest
> = new Map([
  ["GET", HttpClientRequest.get],
  ["POST", HttpClientRequest.post],
  ["PUT", HttpClientRequest.put],
  ["PATCH", HttpClientRequest.patch],
  ["DELETE", HttpClientRequest.delete],
  ["HEAD", HttpClientRequest.head],
  ["OPTIONS", HttpClientRequest.options],
  ["TRACE", HttpClientRequest.trace],
  ["QUERY", HttpClientRequest.query],
]);

function makeEffectFetch(
  httpClient: HttpClient.HttpClient,
  runPromise: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>
) {
  return async (url: string, init: RequestInit): Promise<Response> => {
    const headers = new Headers(init.headers);

    const createRequest =
      requestByMethod.get((init.method ?? "POST").toUpperCase()) ??
      HttpClientRequest.post;

    let request = createRequest(url).pipe(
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
      httpClient.execute(request).pipe(
        Effect.flatMap((response) =>
          response.arrayBuffer.pipe(
            Effect.map((bytes) => ({
              body: bytes.byteLength === 0 ? null : bytes,
              status: response.status,
              responseHeaders: new Headers(Object.entries(response.headers)),
            }))
          )
        )
      )
    );

    return new Response(body, { status, headers: responseHeaders });
  };
}

function makeLinearClient(
  credentials: LinearCredentials,
  fetch: (url: string, init: RequestInit) => Promise<Response>
): LinearSdk {
  const graphqlClient = new LinearGraphQLClient(linearApiUrl, {
    headers: {
      Authorization: Redacted.value(credentials.secrets.apiKey),
    },
    fetch,
  });

  return new LinearSdk(async (doc, vars) => {
    try {
      return await graphqlClient.request(doc, vars);
    } catch (error) {
      if (error instanceof GraphQLClientError || error instanceof LinearError) {
        throw parseLinearError(error);
      }

      throw error;
    }
  });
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

      return (credentials: LinearCredentials) => ({
        use: Effect.fn("LinearApi.use")(function* <A>(
          fn: (client: LinearSdk) => Promise<A>
        ): Effect.fn.Return<A, ProviderCredentialsRejectedError> {
          const services = yield* Effect.context();

          const linearClient = makeLinearClient(
            credentials,
            makeEffectFetch(httpClient, Effect.runPromiseWith(services))
          );

          return yield* Effect.tryPromise(
            async () => await fn(linearClient)
          ).pipe(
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
          );
        }),
      });
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
