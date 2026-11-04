import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Predicate, Schema } from "effect";

import type { ExternalScopeConnectorShape } from "../connector.ts";
import { ExternalClient, ExternalProject } from "../connector.ts";
import { TogglApiClient } from "./toggl-api-client.ts";

export class TogglConnector extends Context.Service<
  TogglConnector,
  ExternalScopeConnectorShape<"toggl">
>()("@recount/runtime-server/connector/TogglConnector") {
  static readonly layer = Layer.effect(
    TogglConnector,
    Effect.gen(function* () {
      const togglApiClient = yield* TogglApiClient;

      return TogglConnector.of({
        open: (credentials) => {
          const toggl = togglApiClient(credentials.secrets);

          return Effect.succeed({
            getExternalScopeId: Effect.succeed(credentials.externalScopeId),
            listClients: Effect.gen(function* () {
              const clients = yield* toggl.listActiveClients(
                credentials.externalScopeId
              );

              return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
                clients.map((client) => ({
                  externalId: String(client.id),
                  name: client.name,
                }))
              ).pipe(Effect.orDie);
            }).pipe(Effect.withSpan("TogglConnector.listClients")),
            listProjects: Effect.gen(function* () {
              const projects = yield* toggl.listActiveProjects(
                credentials.externalScopeId
              );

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
            }).pipe(Effect.withSpan("TogglConnector.listProjects")),
          });
        },
        listExternalScopes: Effect.fn("TogglConnector.listExternalScopes")(
          function* (credentials) {
            const workspaces = yield* togglApiClient(credentials.secrets)
              .listWorkspaces;

            return workspaces.map((workspace) => ({
              externalScopeId: ExternalScopeId.make(String(workspace.id)),
              name: workspace.name,
            }));
          }
        ),
      });
    })
  );
}
