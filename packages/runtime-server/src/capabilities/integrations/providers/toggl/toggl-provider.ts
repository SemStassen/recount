import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Predicate, Schema } from "effect";

import type { ProviderShape } from "../provider.ts";
import { ExternalClient, ExternalProject } from "../provider.ts";
import { TogglApiClient } from "./toggl-api-client.ts";

export class TogglProvider extends Context.Service<
  TogglProvider,
  ProviderShape<"toggl">
>()("@recount/runtime-server/integrations/TogglProvider") {
  static readonly layer = Layer.effect(
    TogglProvider,
    Effect.gen(function* () {
      const togglApiClient = yield* TogglApiClient;

      return TogglProvider.of((credentials) => {
        const toggl = togglApiClient(credentials);

        return Effect.succeed({
          getExternalScopeId: Effect.gen(function* () {
            yield* toggl.listClients;

            // The import reads every Toggl workspace of the user at once. Toggl's IDs are unique
            // across workspaces, so all Toggl records share one scope.
            return ExternalScopeId.make("toggl");
          }).pipe(Effect.withSpan("TogglProvider.getExternalScopeId")),
          listClients: Effect.gen(function* () {
            const clients = yield* toggl.listClients;

            return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
              clients.map((client) => ({
                externalId: String(client.id),
                name: client.name,
              }))
            ).pipe(Effect.orDie);
          }).pipe(Effect.withSpan("TogglProvider.listClients")),
          listProjects: Effect.gen(function* () {
            const projects = yield* toggl.listActiveProjects;

            return yield* Schema.decodeEffect(Schema.Array(ExternalProject))(
              projects.map((project) => ({
                externalId: String(project.id),
                name: project.name,
                color: project.color ?? null,
                // Toggl projects have no description.
                summary: null,
                externalClientId: Predicate.isNullish(project.client_id)
                  ? null
                  : String(project.client_id),
              }))
            ).pipe(Effect.orDie);
          }).pipe(Effect.withSpan("TogglProvider.listProjects")),
        });
      });
    })
  );
}
