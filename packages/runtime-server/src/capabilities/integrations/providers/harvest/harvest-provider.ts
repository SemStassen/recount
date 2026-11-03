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

        return {
          getExternalScopeId: Effect.gen(function* () {
            const accountId = yield* harvest.getAccountId;

            return ExternalScopeId.make(String(accountId));
          }).pipe(Effect.withSpan("HarvestProvider.getExternalScopeId")),
          listClients: Effect.gen(function* () {
            const clients = yield* harvest.listClients;

            return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
              clients.map((client) => ({
                externalId: String(client.id),
                name: client.name,
              }))
            ).pipe(Effect.orDie);
          }).pipe(Effect.withSpan("HarvestProvider.listClients")),
          listProjects: Effect.gen(function* () {
            const projects = yield* harvest.listActiveProjects;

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
        };
      });
    })
  );
}
