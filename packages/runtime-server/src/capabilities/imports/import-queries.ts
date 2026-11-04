import {
  Database,
  clientIntegrationsTable,
  clientsTable,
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

import { IntegrationProviders } from "#capabilities/connections";
import type {
  ExternalScope,
  ExternalScopeListCredentials,
  ImportSourceCredentials,
  ProviderCredentialsRejectedError,
} from "#capabilities/connections";

import { linkExternalRecords } from "./import-links.ts";
import type {
  LinkedExternalClient,
  LinkedExternalProject,
} from "./import-links.ts";
import { ImportReader } from "./import-reader.ts";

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

interface ImportQueriesShape {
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

export class ImportQueries extends Context.Service<
  ImportQueries,
  ImportQueriesShape
>()("@recount/runtime-server/imports/ImportQueries") {
  static readonly layer = Layer.effect(
    ImportQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;
      const importReader = yield* ImportReader;
      const integrationProviders = yield* IntegrationProviders;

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

      return ImportQueries.of({
        listExternalScopes: integrationProviders.listExternalScopes,
        previewImport: Effect.fn("ImportQueries.previewImport")(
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
