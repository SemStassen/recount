import { AuthenticationLinearError, LinearClient } from "@linear/sdk";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import type { LinearCredentials } from "@recount/domain/connector";
import { Context, Effect, Layer, Redacted } from "effect";
import type { Cause } from "effect";

/**
 * Authentication with a personal API key and SDK queries:
 * @see https://linear.app/developers/graphql#personal-api-keys
 * @see https://linear.app/developers/sdk
 */
export class LinearApiClient extends Context.Service<LinearApiClient>()(
  "@recount/runtime-server/connector/LinearApiClient",
  {
    make: Effect.succeed((credentials: LinearCredentials) => {
      const linearClient = new LinearClient({
        apiKey: Redacted.value(credentials.secrets.apiKey),
      });

      const use = Effect.fn("LinearApi.use")(function* <A>(
        fn: (client: LinearClient) => Promise<A>
      ): Effect.fn.Return<A, ProviderCredentialsRejectedError> {
        return yield* Effect.tryPromise(
          async () => await fn(linearClient)
        ).pipe(
          Effect.catchIf(
            (error: Cause.UnknownError) =>
              error.cause instanceof AuthenticationLinearError,
            () =>
              Effect.fail(
                new ProviderCredentialsRejectedError({ provider: "linear" })
              ),
            Effect.die
          )
        );
      });

      return {
        getOrganization: use(async (client) => {
          const { id } = await client.organization;

          return { id };
        }),
        listActiveProjects: use(async (client) => {
          const projectConnection = await client.projects({
            includeArchived: false,
          });

          // @see https://linear.app/developers/pagination
          while (projectConnection.pageInfo.hasNextPage) {
            // oxlint-disable-next-line eslint/no-await-in-loop -- Cursor pagination depends on the preceding response.
            await projectConnection.fetchNext();
          }

          return projectConnection.nodes.map(
            ({ id, name, color, description }) => ({
              id,
              name,
              color,
              description,
            })
          );
        }),
      };
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
