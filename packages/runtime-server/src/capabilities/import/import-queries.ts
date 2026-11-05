import {
  Database,
  clientLinksTable,
  clientsTable,
  projectLinksTable,
} from "@recount/db";
import { ClientRow } from "@recount/domain/client/ports";
import { ClientLink, ProjectLink } from "@recount/domain/connector";
import { requirePermission, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { Connectors } from "#capabilities/connector";
import type {
  ExternalScope,
  ExternalScopeListCredentials,
  ImportSourceCredentials,
  ProviderCredentialsRejectedError,
} from "#capabilities/connector";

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
    AuthorizationError | ProviderCredentialsRejectedError
  >;
  readonly previewImport: (
    credentials: ImportSourceCredentials
  ) => Effect.Effect<
    ImportPreview,
    AuthorizationError | ProviderCredentialsRejectedError
  >;
}

export class ImportQueries extends Context.Service<
  ImportQueries,
  ImportQueriesShape
>()("@recount/runtime-server/import/ImportQueries") {
  static readonly layer = Layer.effect(
    ImportQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;
      const importReader = yield* ImportReader;
      const connectors = yield* Connectors;

      const ProviderExternalScope = Schema.Struct({
        provider: ClientLink.fields.provider,
        externalScopeId: ClientLink.fields.externalScopeId,
      });

      const listClientLinks = SqlSchema.findAll({
        Request: ProviderExternalScope,
        Result: Schema.Struct({
          externalClientId: ClientLink.fields.externalClientId,
          client: ClientRow,
        }),
        execute: (externalScope) =>
          database.drizzle
            .select({
              externalClientId: clientLinksTable.externalClientId,
              client: clientsTable,
            })
            .from(clientLinksTable)
            .innerJoin(
              clientsTable,
              and(
                eq(clientsTable.id, clientLinksTable.clientId),
                eq(clientsTable.workspaceId, clientLinksTable.workspaceId)
              )
            )
            .where(
              and(
                eq(clientLinksTable.workspaceId, workspaceActor.workspaceId),
                eq(clientLinksTable.provider, externalScope.provider),
                eq(
                  clientLinksTable.externalScopeId,
                  externalScope.externalScopeId
                )
              )
            )
            .execute(),
      });

      const listProjectLinks = SqlSchema.findAll({
        Request: ProviderExternalScope,
        Result: ProjectLink,
        execute: (externalScope) =>
          database.drizzle
            .select()
            .from(projectLinksTable)
            .where(
              and(
                eq(projectLinksTable.workspaceId, workspaceActor.workspaceId),
                eq(projectLinksTable.provider, externalScope.provider),
                eq(
                  projectLinksTable.externalScopeId,
                  externalScope.externalScopeId
                )
              )
            )
            .execute(),
      });

      return ImportQueries.of({
        listExternalScopes: Effect.fn("ImportQueries.listExternalScopes")(
          function* (credentials) {
            yield* requirePermission(workspaceActor, "manageImports");

            return yield* connectors.listExternalScopes(credentials);
          }
        ),
        previewImport: Effect.fn("ImportQueries.previewImport")(
          function* (credentials) {
            yield* requirePermission(workspaceActor, "manageImports");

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
