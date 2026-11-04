import { ExternalScopeId } from "@recount/kernel";
import { Context, Effect, Layer, Predicate, Schema } from "effect";
import type { Scope } from "effect";

import type {
  TogglCredentials,
  WorkspaceListCredentials,
} from "../provider-credentials.ts";
import type {
  ExternalWorkspace,
  ProviderApi,
  ProviderCredentialsRejectedError,
} from "../provider.ts";
import { ExternalClient, ExternalProject } from "../provider.ts";
import { TogglApiClient } from "./toggl-api-client.ts";

interface TogglProviderShape {
  /** Opens the Toggl workspace that the credentials name. */
  readonly open: (
    credentials: TogglCredentials
  ) => Effect.Effect<
    ProviderApi,
    ProviderCredentialsRejectedError,
    Scope.Scope
  >;
  /** Lists the Toggl workspaces of the token's user. This read checks the token. */
  readonly listWorkspaces: (
    credentials: Extract<
      WorkspaceListCredentials,
      { readonly provider: "toggl" }
    >
  ) => Effect.Effect<
    ReadonlyArray<ExternalWorkspace>,
    ProviderCredentialsRejectedError
  >;
}

export class TogglProvider extends Context.Service<
  TogglProvider,
  TogglProviderShape
>()("@recount/runtime-server/integrations/TogglProvider") {
  static readonly layer = Layer.effect(
    TogglProvider,
    Effect.gen(function* () {
      const togglApiClient = yield* TogglApiClient;

      return TogglProvider.of({
        open: (credentials) => {
          const toggl = togglApiClient(credentials.secrets);

          return Effect.succeed({
            getExternalScopeId: Effect.succeed(credentials.workspaceId),
            listClients: Effect.gen(function* () {
              const clients = yield* toggl.listActiveClients(
                credentials.workspaceId
              );

              return yield* Schema.decodeEffect(Schema.Array(ExternalClient))(
                clients.map((client) => ({
                  externalId: String(client.id),
                  name: client.name,
                }))
              ).pipe(Effect.orDie);
            }).pipe(Effect.withSpan("TogglProvider.listClients")),
            listProjects: Effect.gen(function* () {
              const projects = yield* toggl.listActiveProjects(
                credentials.workspaceId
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
            }).pipe(Effect.withSpan("TogglProvider.listProjects")),
          });
        },
        listWorkspaces: Effect.fn("TogglProvider.listWorkspaces")(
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
