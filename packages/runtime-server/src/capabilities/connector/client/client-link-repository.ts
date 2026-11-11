import { Database, clientLinksTable } from "@recount/db";
import { ClientLink } from "@recount/domain/connector";
import { WorkspaceActor } from "@recount/kernel";
import type { WorkspaceWriteOrder } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

interface ClientLinkRepositoryShape {
  readonly upsert: (
    clientLink: ClientLink
  ) => Effect.Effect<ClientLink, never, WorkspaceWriteOrder>;
}

export class ClientLinkRepository extends Context.Service<
  ClientLinkRepository,
  ClientLinkRepositoryShape
>()("@recount/runtime-server/connector/ClientLinkRepository") {
  static readonly layer = Layer.effect(
    ClientLinkRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const upsertClientLink = SqlSchema.findOne({
        Request: ClientLink,
        Result: ClientLink,
        execute: (clientLink) =>
          database.drizzle
            .insert(clientLinksTable)
            .values({
              ...clientLink,
              workspaceId: workspaceActor.workspaceId,
            })
            .onConflictDoUpdate({
              target: [
                clientLinksTable.workspaceId,
                clientLinksTable.provider,
                clientLinksTable.externalScopeId,
                clientLinksTable.externalClientId,
              ],
              set: { clientId: clientLink.clientId },
            })
            .returning()
            .execute(),
      });

      return ClientLinkRepository.of({
        upsert: Effect.fn("ClientLinkRepository.upsert")(
          function* (clientLink) {
            return yield* upsertClientLink(clientLink).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
