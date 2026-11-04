import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ExternalScopeConnectorShape } from "../connector.ts";
import { ExternalClient, ExternalProject } from "../connector.ts";
import { HarvestApiClient } from "./harvest-api-client.ts";

export class HarvestConnector extends Context.Service<
  HarvestConnector,
  ExternalScopeConnectorShape<"harvest">
>()("@recount/runtime-server/connector/HarvestConnector") {
  static readonly layer = Layer.effect(
    HarvestConnector,
    Effect.gen(function* () {
      const harvestApiClient = yield* HarvestApiClient;

      return HarvestConnector.of({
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
            }).pipe(Effect.withSpan("HarvestConnector.listClients")),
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
            }).pipe(Effect.withSpan("HarvestConnector.listProjects")),
          });
        },
        listExternalScopes: Effect.fn("HarvestConnector.listExternalScopes")(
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
