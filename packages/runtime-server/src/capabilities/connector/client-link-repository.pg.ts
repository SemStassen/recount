import { Database, clientLinksTable } from "@recount/db";
import { ClientLink } from "@recount/domain/connector";
import { ClientLinkRepository } from "@recount/domain/connector/ports";
import { WorkspaceActor } from "@recount/kernel";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

export const clientLinkRepositoryPgLayer = Layer.effect(
  ClientLinkRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const upsertClientLink = SqlSchema.void({
      Request: ClientLink,
      execute: (clientLink) =>
        database.drizzle
          .insert(clientLinksTable)
          .values({ ...clientLink, workspaceId: workspaceActor.workspaceId })
          .onConflictDoUpdate({
            target: [
              clientLinksTable.workspaceId,
              clientLinksTable.provider,
              clientLinksTable.externalScopeId,
              clientLinksTable.externalClientId,
            ],
            set: clientLink,
          })
          .execute(),
    });

    return ClientLinkRepository.of({
      upsert: (clientLink) => upsertClientLink(clientLink).pipe(Effect.orDie),
    });
  })
);
