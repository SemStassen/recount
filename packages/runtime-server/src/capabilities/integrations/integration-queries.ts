import { Database, integrationsTable } from "@recount/db";
import type { IntegrationProvider } from "@recount/domain/integrations";
import type {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  ProjectId,
} from "@recount/kernel";
import { WorkspaceActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { ImportReader } from "./import-reader.ts";
import { Integration } from "./integration.ts";
import type { ApiKeyCredentials } from "./providers/api-key-credentials.ts";
import type { ProviderError } from "./providers/provider.ts";

/** The Integration Provider's records, each with the local record an Import links it to. */
interface ImportPreview {
  readonly clients: ReadonlyArray<{
    readonly externalId: ExternalClientId;
    readonly name: string;
    readonly clientId: ClientId | null;
  }>;
  readonly projects: ReadonlyArray<{
    readonly externalId: ExternalProjectId;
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
      const importReader = yield* ImportReader;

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
            const externalRecords = yield* importReader.readExternalRecords(
              provider,
              credentials
            );

            const { clients, projects } =
              yield* importReader.withLinks(externalRecords);

            return {
              clients: clients.map((client) => ({
                externalId: client.id,
                name: client.name,
                clientId: client.clientId,
              })),
              projects: projects.map((project) => ({
                externalId: project.id,
                name: project.name,
                externalClientId: project.clientId,
                projectId: project.projectId,
              })),
            };
          }
        ),
      });
    })
  );
}
