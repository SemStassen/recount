import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalClient, ExternalProject } from "../provider.ts";
import { HarvestApiClient } from "./harvest-api-client.ts";

export class HarvestProvider extends Context.Service<
  HarvestProvider,
  ProviderShape<"harvest">
>()("@recount/runtime-server/integrations/HarvestProvider") {
  static readonly layer = Layer.effect(
    HarvestProvider,
    Effect.gen(function* () {
      const harvestApiClient = yield* HarvestApiClient;

      return HarvestProvider.of((credentials) => {
        const harvest = harvestApiClient(credentials);

        return Effect.succeed({
          listWorkspaces: Effect.gen(function* () {
            const accounts = yield* harvest.listAccounts;

            return accounts.map((account) => ({
              externalScopeId: ExternalScopeId.make(String(account.id)),
              name: account.name,
            }));
          }).pipe(Effect.withSpan("HarvestProvider.listWorkspaces")),
          listClients: Effect.fn("HarvestProvider.listClients")(function* (
            externalScopeId: ExternalScopeId
          ) {
            const clients = yield* harvest.listClients(externalScopeId);

            return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
              clients.map((client) => ({
                externalId: String(client.id),
                name: client.name,
              }))
            ).pipe(Effect.orDie);
          }),
          listProjects: Effect.fn("HarvestProvider.listProjects")(function* (
            externalScopeId: ExternalScopeId
          ) {
            const projects = yield* harvest.listActiveProjects(externalScopeId);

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
          }),
        });
      });
    })
  );
}
