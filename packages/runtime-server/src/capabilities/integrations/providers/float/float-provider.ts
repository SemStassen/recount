import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Predicate, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalClient, ExternalProject } from "../provider.ts";
import { FloatApiClient } from "./float-api-client.ts";

export class FloatProvider extends Context.Service<
  FloatProvider,
  ProviderShape
>()("@recount/runtime-server/integrations/FloatProvider") {
  static readonly layer = Layer.effect(
    FloatProvider,
    Effect.gen(function* () {
      const floatApiClient = yield* FloatApiClient;

      return FloatProvider.of((credentials) => {
        const float = floatApiClient(credentials);
        // Float exposes no account ID. Its IDs span accounts, so every record uses the same scope.
        const externalScopeId = ExternalScopeId.make("float");

        return {
          getExternalScopeId: Effect.gen(function* () {
            yield* float.listClients;

            return externalScopeId;
          }).pipe(Effect.withSpan("FloatProvider.getExternalScopeId")),
          readExternalRecords: Effect.gen(function* () {
            const records = yield* Effect.all(
              {
                clients: float.listClients,
                projects: float.listActiveProjects,
              },
              { concurrency: "unbounded" }
            );

            const clients = yield* Schema.decodeEffect(
              Schema.Array(ExternalClient)
            )(
              records.clients.map((client) => ({
                externalId: String(client.client_id),
                name: client.name,
              }))
            ).pipe(Effect.orDie);
            const projects = yield* Schema.decodeEffect(
              Schema.Array(ExternalProject)
            )(
              records.projects.map((project) => ({
                externalId: String(project.project_id),
                name: project.name,
                // Float sends hex colors without the leading `#`.
                color: Predicate.isNullish(project.color)
                  ? null
                  : `#${project.color}`,
                summary: project.notes ?? null,
                externalClientId: Predicate.isNullish(project.client_id)
                  ? null
                  : String(project.client_id),
              }))
            ).pipe(Effect.orDie);
            return { externalScopeId, clients, projects };
          }).pipe(Effect.withSpan("FloatProvider.readExternalRecords")),
        };
      });
    })
  );
}
