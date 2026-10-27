import { Database, integrationsTable } from "@recount/db";
import type {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  IntegrationProvider,
  ProjectId,
} from "@recount/kernel";
import { WorkspaceActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { ClientIntegrationRepository } from "./client/client-integration-repository.ts";
import { Integration } from "./integration.ts";
import { ProjectIntegrationRepository } from "./project/project-integration-repository.ts";
import type { ApiKeyCredentials } from "./providers/api-key-credentials.ts";
import { FloatProvider } from "./providers/float/float-provider.ts";
import { LinearProvider } from "./providers/linear/linear-provider.ts";
import type { ProviderError, ProviderShape } from "./providers/provider.ts";

/** Upstream records with the local record each one is already linked to. */
interface ImportPreview {
  readonly clients: ReadonlyArray<{
    readonly id: ExternalClientId;
    readonly name: string;
    readonly clientId: ClientId | null;
  }>;
  readonly projects: ReadonlyArray<{
    readonly id: ExternalProjectId;
    readonly name: string;
    readonly externalClientId: ExternalClientId | null;
    readonly projectId: ProjectId | null;
  }>;
}

interface IntegrationQueriesShape {
  readonly list: Effect.Effect<Array<Integration>>;
  readonly previewImport: (
    provider: IntegrationProvider,
    credentials: ApiKeyCredentials
  ) => Effect.Effect<ImportPreview, ProviderError>;
}

export class IntegrationQueries extends Context.Service<
  IntegrationQueries,
  IntegrationQueriesShape
>()("@recount/integrations/IntegrationQueries") {
  static readonly layer = Layer.effect(
    IntegrationQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;
      const linearProvider = yield* LinearProvider;
      const floatProvider = yield* FloatProvider;
      const clientIntegrationRepository = yield* ClientIntegrationRepository;
      const projectIntegrationRepository = yield* ProjectIntegrationRepository;

      const providers = {
        linear: linearProvider,
        float: floatProvider,
      } satisfies Record<IntegrationProvider, ProviderShape>;

      const listIntegrations = SqlSchema.findAll({
        Request: Schema.Void,
        Result: Integration,
        execute: () =>
          database.drizzle
            .select()
            .from(integrationsTable)
            .where(
              eq(integrationsTable.workspaceId, workspaceActor.workspaceId)
            ),
      });

      return IntegrationQueries.of({
        list: listIntegrations().pipe(
          Effect.orDie,
          Effect.withSpan("IntegrationQueries.list")
        ),
        previewImport: Effect.fn("IntegrationQueries.previewImport")(
          function* (provider, credentials) {
            const upstream = providers[provider](credentials);

            const { externalScopeId, clients, projects } = yield* Effect.all(
              {
                externalScopeId: upstream.getExternalScopeId,
                clients: upstream.listClients,
                projects: upstream.listProjects,
              },
              { concurrency: "unbounded" }
            );

            const [clientIntegrations, projectIntegrations] = yield* Effect.all(
              [
                clientIntegrationRepository.listByScope({
                  provider,
                  externalScopeId,
                }),
                projectIntegrationRepository.listByScope({
                  provider,
                  externalScopeId,
                }),
              ],
              { concurrency: "unbounded" }
            );

            const clientIds = new Map(
              clientIntegrations.map((clientIntegration) => [
                clientIntegration.externalClientId,
                clientIntegration.clientId,
              ])
            );

            const projectIds = new Map(
              projectIntegrations.map((projectIntegration) => [
                projectIntegration.externalProjectId,
                projectIntegration.projectId,
              ])
            );

            return {
              clients: clients.map((client) => ({
                id: client.id,
                name: client.name,
                clientId: clientIds.get(client.id) ?? null,
              })),
              projects: projects.map((project) => ({
                id: project.id,
                name: project.name,
                externalClientId: project.clientId,
                projectId: projectIds.get(project.id) ?? null,
              })),
            };
          }
        ),
      });
    })
  );
}
