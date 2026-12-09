import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import type { HarvestCredentials } from "@recount/domain/connector";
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

/** @see https://help.getharvest.com/api-v2/authentication-api/authentication/authentication/ */
const HarvestAccounts = Schema.Struct({
  accounts: Schema.Array(
    Schema.Struct({
      id: Schema.Int,
      name: Schema.String,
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

/**
 * Authentication, User-Agent, rate limits and paging:
 * @see https://help.getharvest.com/api-v2/introduction/overview/general/
 */
export class HarvestApiClient extends Context.Service<HarvestApiClient>()(
  "@recount/runtime-server/connector/HarvestApiClient",
  {
    make: Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      return (secrets: HarvestCredentials["secrets"]) => {
        const harvestClient = httpClient.pipe(
          HttpClient.mapRequest((request) =>
            request.pipe(
              HttpClientRequest.bearerToken(
                Redacted.value(secrets.accessToken)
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
          }),
          // Harvest answers 401 or 403 to a rejected token. Every other
          // failure is a defect.
          HttpClient.catch((error: HttpClientError.HttpClientError) => {
            if (
              error.response?.status === 401 ||
              error.response?.status === 403
            ) {
              return Effect.fail(
                new ProviderCredentialsRejectedError({ provider: "harvest" })
              );
            }

            return Effect.die(error);
          })
        );

        // Harvest pages clients and projects by cursor, so each page links the next one.
        const listAll = Effect.fn("HarvestApi.listAll")(
          function* <
            P extends { readonly links: { readonly next: string | null } },
            I,
            A,
          >(
            accountId: string,
            request: HttpClientRequest.HttpClientRequest,
            page: Schema.Codec<P, I>,
            items: (page: P) => ReadonlyArray<A>
          ) {
            return yield* Stream.paginate(
              // 2000 is Harvest's largest page.
              HttpClientRequest.appendUrlParams(request, { per_page: 2000 }),
              (pageRequest) =>
                Effect.gen(function* () {
                  const response = yield* harvestClient.execute(
                    HttpClientRequest.setHeader(
                      pageRequest,
                      "Harvest-Account-Id",
                      accountId
                    )
                  );

                  const body = yield* HttpClientResponse.schemaBodyJson(page)(
                    response
                  ).pipe(Effect.orDie);

                  return [
                    items(body),
                    Option.map(Option.fromNullishOr(body.links.next), (next) =>
                      HttpClientRequest.get(next)
                    ),
                  ] as const;
                })
            ).pipe(Stream.runCollect);
          },
          (effect, _accountId, request) =>
            Effect.andThen(
              Effect.annotateCurrentSpan("url", request.url),
              effect
            )
        );

        return {
          // A personal access token belongs to a Harvest user, who can be in
          // several Harvest and Forecast accounts.
          listAccounts: Effect.gen(function* () {
            const response = yield* harvestClient.get(
              "https://id.getharvest.com/api/v2/accounts"
            );

            const { accounts } = yield* HttpClientResponse.schemaBodyJson(
              HarvestAccounts
            )(response).pipe(Effect.orDie);

            const harvestAccounts = accounts.filter(
              ({ product }) => product === "harvest"
            );

            // A token without a Harvest account (for example a Forecast-only user) can't import anything.
            if (harvestAccounts.length === 0) {
              return yield* new ProviderCredentialsRejectedError({
                provider: "harvest",
              });
            }

            return harvestAccounts;
          }).pipe(Effect.withSpan("HarvestApi.listAccounts")),
          listClients: (accountId: string) =>
            listAll(
              accountId,
              HttpClientRequest.get("https://api.harvestapp.com/v2/clients"),
              HarvestClientsPage,
              (page) => page.clients
            ),
          listActiveProjects: (accountId: string) =>
            listAll(
              accountId,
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
