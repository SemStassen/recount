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
          listWorkspaces: Effect.gen(function* () {
            const workspaces = yield* toggl.listWorkspaces;

            return workspaces.map((workspace) => ({
              externalScopeId: ExternalScopeId.make(String(workspace.id)),
              name: workspace.name,
            }));
          }).pipe(Effect.withSpan("TogglProvider.listWorkspaces")),
          listClients: Effect.fn("TogglProvider.listClients")(function* (
            externalScopeId: ExternalScopeId
          ) {
            const clients = yield* toggl.listActiveClients(externalScopeId);

            return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
              clients.map((client) => ({
                externalId: String(client.id),
                name: client.name,
              }))
            ).pipe(Effect.orDie);
          }),
          listProjects: Effect.fn("TogglProvider.listProjects")(function* (
            externalScopeId: ExternalScopeId
          ) {
            const projects = yield* toggl.listActiveProjects(externalScopeId);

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
          }),
        });
      });
    })
  );
}
