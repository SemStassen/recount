import { Database, clientIntegrationsTable, clientsTable } from "@recount/db";
import { ClientIntegration } from "@recount/domain/integrations";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq, getTableColumns, isNull } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface ClientIntegrationRepositoryShape {
  /** Lists only links to unarchived Clients, because an archived Client cannot get new Projects. */
  readonly listActiveByScope: (scope: {
    provider: ClientIntegration["provider"];
    externalScopeId: ClientIntegration["externalScopeId"];
  }) => Effect.Effect<Array<ClientIntegration>>;
  readonly upsert: (
    clientIntegration: ClientIntegration
  ) => Effect.Effect<ClientIntegration>;
}

export class ClientIntegrationRepository extends Context.Service<
  ClientIntegrationRepository,
  ClientIntegrationRepositoryShape
>()("@recount/integrations/ClientIntegrationRepository") {
  static readonly layer = Layer.effect(
    ClientIntegrationRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const listActiveClientIntegrationsByScope = SqlSchema.findAll({
        Request: Schema.Struct({
          provider: ClientIntegration.fields.provider,
          externalScopeId: ClientIntegration.fields.externalScopeId,
        }),
        Result: ClientIntegration,
        execute: (scope) =>
          database.drizzle
            .select(getTableColumns(clientIntegrationsTable))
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
                isNull(clientsTable.archivedAt),
                eq(
                  clientIntegrationsTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(clientIntegrationsTable.provider, scope.provider),
                eq(
                  clientIntegrationsTable.externalScopeId,
                  scope.externalScopeId
                )
              )
            )
            .execute(),
      });

      const upsertClientIntegration = SqlSchema.findOne({
        Request: ClientIntegration,
        Result: ClientIntegration,
        execute: (clientIntegration) =>
          database.drizzle
            .insert(clientIntegrationsTable)
            .values({
              ...clientIntegration,
              workspaceId: workspaceActor.workspaceId,
            })
            .onConflictDoUpdate({
              target: [
                clientIntegrationsTable.workspaceId,
                clientIntegrationsTable.provider,
                clientIntegrationsTable.externalScopeId,
                clientIntegrationsTable.externalClientId,
              ],
              set: { clientId: clientIntegration.clientId },
            })
            .returning()
            .execute(),
      });

      return ClientIntegrationRepository.of({
        listActiveByScope: Effect.fn(
          "ClientIntegrationRepository.listActiveByScope"
        )(function* (scope) {
          return yield* listActiveClientIntegrationsByScope(scope).pipe(
            Effect.orDie
          );
        }),
        upsert: Effect.fn("ClientIntegrationRepository.upsert")(
          function* (clientIntegration) {
            return yield* upsertClientIntegration(clientIntegration).pipe(
              Effect.orDie
            );
          }
        ),
      });
    })
  );
}
