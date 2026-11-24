import {
  AuthenticationLinearError,
  ForbiddenLinearError,
  InternalLinearError,
  LinearClient,
  LinearError,
  NetworkLinearError,
  RatelimitedLinearError,
} from "@linear/sdk";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import type { LinearCredentials } from "@recount/domain/connector";
import { Context, Effect, Layer, Redacted, Schedule } from "effect";
import type { Cause } from "effect";

/**
 * Linear caps a page at 250 nodes.
 * @see https://linear.app/developers/pagination
 */
const pageSize = 250;

// The SDK names an error after its first GraphQL error before its HTTP status, so both are read.
const linearError = ({ cause }: Cause.UnknownError) =>
  cause instanceof LinearError ? cause : undefined;

const isTransient = (error: Cause.UnknownError) => {
  const cause = linearError(error);

  return (
    cause instanceof RatelimitedLinearError ||
    cause instanceof NetworkLinearError ||
    cause instanceof InternalLinearError ||
    cause?.status === 429 ||
    (cause?.status ?? 0) >= 500
  );
};

const isRejectedKey = (error: Cause.UnknownError) => {
  const cause = linearError(error);

  return (
    cause instanceof AuthenticationLinearError ||
    cause instanceof ForbiddenLinearError ||
    cause?.status === 401 ||
    cause?.status === 403
  );
};

/**
 * Authentication with a personal API key, rate limits and SDK queries:
 * @see https://linear.app/developers/graphql#personal-api-keys
 * @see https://linear.app/developers/rate-limiting
 * @see https://linear.app/developers/sdk
 */
export class LinearApiClient extends Context.Service<LinearApiClient>()(
  "@recount/runtime-server/connector/LinearApiClient",
  {
    make: Effect.succeed((credentials: LinearCredentials) => {
      const apiKey = Redacted.value(credentials.secrets.apiKey);

      // Each request gets its own client, so interrupting the Effect aborts the request.
      const use = <A>(fn: (client: LinearClient) => Promise<A>) =>
        Effect.tryPromise(
          async (signal) => await fn(new LinearClient({ apiKey, signal }))
        ).pipe(
          Effect.retry({
            while: isTransient,
            schedule: Schedule.exponential("500 millis"),
            times: 3,
          }),
          // Linear answers a rejected key with an authentication error or 403. Every other
          // failure is a defect.
          Effect.catchIf(
            isRejectedKey,
            () =>
              Effect.fail(
                new ProviderCredentialsRejectedError({ provider: "linear" })
              ),
            Effect.die
          )
        );

      return {
        getOrganization: use(async (client) => {
          const { id } = await client.organization;

          return { id };
        }).pipe(Effect.withSpan("LinearApi.getOrganization")),
        listActiveProjects: use(async (client) => {
          const projectConnection = await client.projects({
            first: pageSize,
            includeArchived: false,
          });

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
        }).pipe(Effect.withSpan("LinearApi.listActiveProjects")),
      };
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
