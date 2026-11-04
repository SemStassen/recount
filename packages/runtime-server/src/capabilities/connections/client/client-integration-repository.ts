import { Database, clientIntegrationsTable } from "@recount/db";
import { ClientIntegration } from "@recount/domain/connections";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

interface ClientIntegrationRepositoryShape {
  readonly upsert: (
    clientIntegration: ClientIntegration
  ) => Effect.Effect<ClientIntegration>;
}

export class ClientIntegrationRepository extends Context.Service<
  ClientIntegrationRepository,
  ClientIntegrationRepositoryShape
>()("@recount/runtime-server/connections/ClientIntegrationRepository") {
  static readonly layer = Layer.effect(
    ClientIntegrationRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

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
