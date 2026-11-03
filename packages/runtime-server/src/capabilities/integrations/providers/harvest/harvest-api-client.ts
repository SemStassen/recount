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
import {
  HttpClient,
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

import type { ImportSourceCredentials } from "../provider-credentials.ts";
import { ProviderCredentialsRejectedError } from "../provider.ts";

/** @see https://help.getharvest.com/api-v2/authentication-api/authentication/authentication/ */
const HarvestAccounts = Schema.Struct({
  accounts: Schema.Array(
    Schema.Struct({
      id: Schema.Int,
      product: Schema.String,
    })
  ),
});

/** @see https://help.getharvest.com/api-v2/introduction/overview/pagination/ */
const HarvestLinks = Schema.Struct({ next: Schema.NullOr(Schema.String) });

/** @see https://help.getharvest.com/api-v2/clients-api/clients/clients/ */
const HarvestClientsPage = Schema.Struct({
  clients: Schema.Array(Schema.Struct({ id: Schema.Int, name: Schema.String })),
  links: HarvestLinks,
});

/** @see https://help.getharvest.com/api-v2/projects-api/projects/projects/ */
const HarvestProjectsPage = Schema.Struct({
  projects: Schema.Array(
    Schema.Struct({
      id: Schema.Int,
      name: Schema.String,
      notes: Schema.optional(Schema.NullOr(Schema.String)),
      client: Schema.Struct({ id: Schema.Int }),
    })
  ),
  links: HarvestLinks,
});

/** Maps 401 and 403 to rejected credentials. Every other failure is a defect. */
const rejectCredentials = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.catchIf(
      (error) =>
        HttpClientError.isHttpClientError(error) &&
        (error.response?.status === 401 || error.response?.status === 403),
      () =>
        Effect.fail(
          new ProviderCredentialsRejectedError({ provider: "harvest" })
        ),
      Effect.die
    )
  );

/**
 * Authentication, User-Agent, rate limits and paging:
 * @see https://help.getharvest.com/api-v2/introduction/overview/general/
 */
export class HarvestApiClient extends Context.Service<HarvestApiClient>()(
  "@recount/runtime-server/integrations/HarvestApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      return (
        credentials: typeof ImportSourceCredentials.cases.harvest.Type
      ) => {
        const harvestClient = httpClient.pipe(
          HttpClient.mapRequest((request) =>
            request.pipe(
              HttpClientRequest.bearerToken(
                Redacted.value(credentials.accessToken)
              ),
              // Harvest rejects requests without an app name and a contact email.
              HttpClientRequest.setHeader(
                "User-Agent",
                "Recount (support@recount.dev)"
              ),
              HttpClientRequest.acceptJson
            )
          ),
          HttpClient.filterStatusOk,
          // Harvest allows 100 requests per 15 seconds and answers 429 with Retry-After.
          HttpClient.retryTransient({
            schedule: Schedule.exponential("500 millis"),
            times: 3,
          })
        );

        // A personal access token belongs to a Harvest user, who can be in
        // several accounts. Every API request names the account in a header.
        const getAccountId = Effect.gen(function* () {
          const { accounts } = yield* harvestClient
            .get("https://id.getharvest.com/api/v2/accounts")
            .pipe(
              Effect.flatMap(
                HttpClientResponse.schemaBodyJson(HarvestAccounts)
              ),
              rejectCredentials
            );

          const account = accounts.find(({ product }) => product === "harvest");

          // A token without a Harvest account (for example a Forecast-only user) can't import anything.
          if (account === undefined) {
            return yield* new ProviderCredentialsRejectedError({
              provider: "harvest",
            });
          }

          return account.id;
        }).pipe(Effect.withSpan("HarvestApi.getAccountId"));

        // Harvest pages clients and projects by cursor, so each page links the next one.
        const listAll = Effect.fn("HarvestApi.listAll")(function* <
          P extends { readonly links: { readonly next: string | null } },
          I,
          A,
        >(
          request: HttpClientRequest.HttpClientRequest,
          page: Schema.Codec<P, I>,
          items: (page: P) => ReadonlyArray<A>
        ) {
          yield* Effect.annotateCurrentSpan("url", request.url);

          const accountId = yield* getAccountId;

          return yield* Stream.paginate(
            // 2000 is Harvest's largest page.
            HttpClientRequest.appendUrlParams(request, { per_page: 2000 }),
            (pageRequest) =>
              Effect.gen(function* () {
                const response = yield* harvestClient.execute(
                  HttpClientRequest.setHeader(
                    pageRequest,
                    "Harvest-Account-Id",
                    String(accountId)
                  )
                );

                const body =
                  yield* HttpClientResponse.schemaBodyJson(page)(response);

                return [
                  items(body),
                  Option.map(Option.fromNullishOr(body.links.next), (next) =>
                    HttpClientRequest.get(next)
                  ),
                ] as const;
              })
          ).pipe(Stream.runCollect, rejectCredentials);
        });

        return {
          getAccountId,
          listClients: listAll(
            HttpClientRequest.get("https://api.harvestapp.com/v2/clients"),
            HarvestClientsPage,
            (page) => page.clients
          ),
          listActiveProjects: listAll(
            HttpClientRequest.get("https://api.harvestapp.com/v2/projects", {
              urlParams: { is_active: true },
            }),
            HarvestProjectsPage,
            (page) => page.projects
          ),
        };
      };
    }),
  }
) {
  static readonly layer = Layer.effect(HarvestApiClient, HarvestApiClient.make);
}
