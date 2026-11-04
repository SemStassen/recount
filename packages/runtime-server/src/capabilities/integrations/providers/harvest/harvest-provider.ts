import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";
import type { Scope } from "effect";

import type {
  HarvestCredentials,
  ExternalScopeListCredentials,
} from "../provider-credentials.ts";
import type {
  ExternalScope,
  ProviderApi,
  ProviderCredentialsRejectedError,
} from "../provider.ts";
import { ExternalClient, ExternalProject } from "../provider.ts";
import { HarvestApiClient } from "./harvest-api-client.ts";

interface HarvestProviderShape {
  /** Opens the Harvest account that the credentials name as external scope. */
  readonly open: (
    credentials: HarvestCredentials
  ) => Effect.Effect<
    ProviderApi,
    ProviderCredentialsRejectedError,
    Scope.Scope
  >;
  /** Lists the Harvest accounts of the token's user. This read checks the token. */
  readonly listExternalScopes: (
    credentials: Extract<
      ExternalScopeListCredentials,
      { readonly provider: "harvest" }
    >
  ) => Effect.Effect<
    ReadonlyArray<ExternalScope>,
    ProviderCredentialsRejectedError
  >;
}

export class HarvestProvider extends Context.Service<
  HarvestProvider,
  HarvestProviderShape
>()("@recount/runtime-server/integrations/HarvestProvider") {
  static readonly layer = Layer.effect(
    HarvestProvider,
    Effect.gen(function* () {
      const harvestApiClient = yield* HarvestApiClient;

      return HarvestProvider.of({
        open: (credentials) => {
          const harvest = harvestApiClient(credentials.secrets);

          return Effect.succeed({
            getExternalScopeId: Effect.succeed(credentials.externalScopeId),
            listClients: Effect.gen(function* () {
              const clients = yield* harvest.listClients(
                credentials.externalScopeId
              );

              return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
                clients.map((client) => ({
                  externalId: String(client.id),
                  name: client.name,
                }))
              ).pipe(Effect.orDie);
            }).pipe(Effect.withSpan("HarvestProvider.listClients")),
            listProjects: Effect.gen(function* () {
              const projects = yield* harvest.listActiveProjects(
                credentials.externalScopeId
              );

              return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
                projects.map((project) => ({
                  externalId: String(project.id),
                  name: project.name,
                  // Harvest projects have no color.
                  color: null,
                  summary: project.notes ?? null,
                  externalClientId: String(project.client.id),
                }))
              ).pipe(Effect.orDie);
            }).pipe(Effect.withSpan("HarvestProvider.listProjects")),
          });
        },
        listExternalScopes: Effect.fn("HarvestProvider.listExternalScopes")(
          function* (credentials) {
            const accounts = yield* harvestApiClient(credentials.secrets)
              .listAccounts;

            return accounts.map((account) => ({
              externalScopeId: ExternalScopeId.make(String(account.id)),
              name: account.name,
            }));
          }
        ),
      });
    })
  );
}
