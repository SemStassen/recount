import {
  AuthenticationLinearError,
  ForbiddenLinearError,
  InternalLinearError,
  LinearClient,
  LinearError,
  NetworkLinearError,
  RatelimitedLinearError,
} from "@linear/sdk";
import {
  ProviderCredentialsRejectedError,
  ProviderUnavailableError,
} from "@recount/domain/connector";
import type { LinearCredentials } from "@recount/domain/connector";
import { Context, Duration, Effect, Layer, Redacted, Schedule } from "effect";
import type { Cause } from "effect";

/**
 * Linear caps a page at 250 nodes.
 * @see https://linear.app/developers/pagination
 */
const pageSize = 250;
const maxPages = 100;
const maxRetryAfterSeconds = 10;

// The SDK names an error after its first GraphQL error before its HTTP status, so both are read.
const linearError = ({ cause }: Cause.UnknownError) =>
  cause instanceof LinearError ? cause : undefined;

const isTransient = (error: Cause.UnknownError) => {
  if (error.cause instanceof TypeError) {
    return true;
  }

  const cause = linearError(error);

  return (
    cause instanceof RatelimitedLinearError ||
    cause instanceof NetworkLinearError ||
    cause instanceof InternalLinearError ||
    (cause?.raw instanceof TypeError &&
      cause.status === undefined &&
      cause.data === undefined) ||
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

const retryAfterDuration = (
  error: Cause.UnknownError
): Duration.Duration | undefined => {
  const cause = linearError(error);

  if (
    cause instanceof RatelimitedLinearError &&
    cause.retryAfter !== undefined &&
    Number.isFinite(cause.retryAfter) &&
    cause.retryAfter > 0
  ) {
    return Duration.seconds(Math.min(cause.retryAfter, maxRetryAfterSeconds));
  }

  return undefined;
};

const retryDelay = (
  input: Cause.UnknownError,
  duration: Duration.Duration
): Duration.Duration => {
  const retryAfter = retryAfterDuration(input);

  if (retryAfter === undefined) {
    return duration;
  }

  return Duration.isGreaterThan(retryAfter, duration) ? retryAfter : duration;
};

const retrySchedule = Schedule.exponential("500 millis").pipe(
  Schedule.jittered,
  Schedule.modifyDelay(
    ({
      input,
      duration,
    }: Schedule.Metadata<Duration.Duration, Cause.UnknownError>) =>
      Effect.succeed(retryDelay(input, duration))
  )
);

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

      // Each request gets its own client, so interrupting the Effect aborts the in-flight HTTP call.
      const use = <A>(fn: (client: LinearClient) => Promise<A>) =>
        Effect.tryPromise(
          async (signal) => await fn(new LinearClient({ apiKey, signal }))
        ).pipe(
          Effect.withSpan("LinearApi.requestAttempt"),
          Effect.retry({
            while: isTransient,
            times: 3,
            schedule: retrySchedule,
          }),
          Effect.catch(
            (
              error
            ): Effect.Effect<
              never,
              ProviderCredentialsRejectedError | ProviderUnavailableError
            > => {
              if (isRejectedKey(error)) {
                return Effect.fail(
                  new ProviderCredentialsRejectedError({ provider: "linear" })
                );
              }

              if (isTransient(error)) {
                return Effect.fail(
                  new ProviderUnavailableError({ provider: "linear" })
                );
              }

              return Effect.die(
                error.cause instanceof Error
                  ? error.cause
                  : new Error(String(error.cause))
              );
            }
          )
        );

      const listActiveProjects = Effect.gen(function* () {
        const projects: Array<{
          readonly id: string;
          readonly name: string;
          readonly color: string;
          readonly description: string;
        }> = [];

        let afterCursor: string | undefined;
        let pagesFetched = 0;

        while (pagesFetched < maxPages) {
          const cursor = afterCursor;

          const page = yield* use(async (client) =>
            cursor === undefined
              ? await client.projects({
                  first: pageSize,
                  includeArchived: false,
                })
              : await client.projects({
                  first: pageSize,
                  after: cursor,
                  includeArchived: false,
                })
          );

          pagesFetched += 1;

          for (const { id, name, color, description } of page.nodes) {
            projects.push({ id, name, color, description });
          }

          const nextCursor = page.pageInfo.endCursor ?? undefined;

          if (
            !page.pageInfo.hasNextPage ||
            nextCursor === undefined ||
            nextCursor === afterCursor
          ) {
            return projects;
          }

          afterCursor = nextCursor;
        }

        return yield* Effect.die(
          new Error(`Linear project pagination exceeded ${maxPages} pages.`)
        );
      }).pipe(Effect.withSpan("LinearApi.listActiveProjects"));

      return {
        getOrganization: use(async (client) => {
          const { id } = await client.organization;

          return { id };
        }).pipe(Effect.withSpan("LinearApi.getOrganization")),
        listActiveProjects,
      };
    }),
  }
) {
  static readonly layer = Layer.effect(LinearApiClient, LinearApiClient.make);
}
