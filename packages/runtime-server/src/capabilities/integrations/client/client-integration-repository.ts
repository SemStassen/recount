import { Database, clientIntegrationsTable } from "@recount/db";
import { ClientIntegration } from "@recount/domain/integrations";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface ClientIntegrationRepositoryShape {
  readonly listByExternalScope: (externalScope: {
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
>()("@recount/runtime-server/integrations/ClientIntegrationRepository") {
  static readonly layer = Layer.effect(
    ClientIntegrationRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const listClientIntegrationsByExternalScope = SqlSchema.findAll({
        Request: Schema.Struct({
          provider: ClientIntegration.fields.provider,
          externalScopeId: ClientIntegration.fields.externalScopeId,
        }),
        Result: ClientIntegration,
        execute: (externalScope) =>
          database.drizzle
            .select()
            .from(clientIntegrationsTable)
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
        listByExternalScope: Effect.fn(
          "ClientIntegrationRepository.listByExternalScope"
        )(function* (externalScope) {
          return yield* listClientIntegrationsByExternalScope(
            externalScope
          ).pipe(Effect.orDie);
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
