import {
  Database,
  clientIntegrationsTable,
  clientsTable,
  integrationsTable,
  projectIntegrationsTable,
} from "@recount/db";
import { ClientRow } from "@recount/domain/client/ports";
import {
  ClientIntegration,
  ProjectIntegration,
} from "@recount/domain/integrations";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { linkExternalRecords } from "./import-links.ts";
import type {
  LinkedExternalClient,
  LinkedExternalProject,
} from "./import-links.ts";
import { ImportReader } from "./import-reader.ts";
import { Integration } from "./integration.ts";
import { IntegrationProviders } from "./providers/integration-providers.ts";
import type {
  ImportSourceCredentials,
  ExternalScopeListCredentials,
} from "./providers/provider-credentials.ts";
import type {
  ExternalScope,
  ProviderCredentialsRejectedError,
} from "./providers/provider.ts";

/** The Integration Provider's records, each with the local record an Import links it to. */
interface ImportPreview {
  readonly clients: ReadonlyArray<
    Pick<LinkedExternalClient, "externalId" | "name" | "clientId">
  >;
  readonly projects: ReadonlyArray<
    Pick<
      LinkedExternalProject,
      "externalId" | "name" | "externalClientId" | "projectId"
    >
  >;
}

interface IntegrationQueriesShape {
  readonly list: Effect.Effect<Array<Integration>>;
  readonly listExternalScopes: (
    credentials: ExternalScopeListCredentials
  ) => Effect.Effect<
    ReadonlyArray<ExternalScope>,
    ProviderCredentialsRejectedError
  >;
  readonly previewImport: (
    credentials: ImportSourceCredentials
  ) => Effect.Effect<ImportPreview, ProviderCredentialsRejectedError>;
}

export class IntegrationQueries extends Context.Service<
  IntegrationQueries,
  IntegrationQueriesShape
>()("@recount/runtime-server/integrations/IntegrationQueries") {
  static readonly layer = Layer.effect(
    IntegrationQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;
      const importReader = yield* ImportReader;
      const integrationProviders = yield* IntegrationProviders;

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

      const ProviderExternalScope = Schema.Struct({
        provider: ClientIntegration.fields.provider,
        externalScopeId: ClientIntegration.fields.externalScopeId,
      });

      const listClientLinks = SqlSchema.findAll({
        Request: ProviderExternalScope,
        Result: Schema.Struct({
          externalClientId: ClientIntegration.fields.externalClientId,
          client: ClientRow,
        }),
        execute: (externalScope) =>
          database.drizzle
            .select({
              externalClientId: clientIntegrationsTable.externalClientId,
              client: clientsTable,
            })
            .from(clientIntegrationsTable)
            .innerJoin(
              clientsTable,
              and(
                eq(clientsTable.id, clientIntegrationsTable.clientId),
                eq(
                  clientsTable.workspaceId,
                  clientIntegrationsTable.workspaceId
                )
              )
            )
            .where(
              and(
                eq(
                  clientIntegrationsTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(clientIntegrationsTable.provider, externalScope.provider),
                eq(
                  clientIntegrationsTable.externalScopeId,
                  externalScope.externalScopeId
                )
              )
            )
            .execute(),
      });

      const listProjectLinks = SqlSchema.findAll({
        Request: ProviderExternalScope,
        Result: ProjectIntegration,
        execute: (externalScope) =>
          database.drizzle
            .select()
            .from(projectIntegrationsTable)
            .where(
              and(
                eq(
                  projectIntegrationsTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(projectIntegrationsTable.provider, externalScope.provider),
                eq(
                  projectIntegrationsTable.externalScopeId,
                  externalScope.externalScopeId
                )
              )
            )
            .execute(),
      });

      return IntegrationQueries.of({
        list: listIntegrations().pipe(
          Effect.orDie,
          Effect.withSpan("IntegrationQueries.list")
        ),
        listExternalScopes: integrationProviders.listExternalScopes,
        previewImport: Effect.fn("IntegrationQueries.previewImport")(
          function* (credentials) {
            const externalRecords =
              yield* importReader.readExternalRecords(credentials);

            const externalScope = {
              provider: externalRecords.provider,
              externalScopeId: externalRecords.externalScopeId,
            };

            const links = yield* Effect.all(
              {
                clients: listClientLinks(externalScope),
                projects: listProjectLinks(externalScope),
              },
              { concurrency: "unbounded" }
            ).pipe(Effect.orDie);

            const { clients, projects } = linkExternalRecords(
              externalRecords,
              links
            );

            return {
              clients: clients.map((client) => ({
                externalId: client.externalId,
                name: client.name,
                clientId: client.clientId,
              })),
              projects: projects.map((project) => ({
                externalId: project.externalId,
                name: project.name,
                externalClientId: project.externalClientId,
                projectId: project.projectId,
              })),
            };
          }
        ),
      });
    })
  );
}
