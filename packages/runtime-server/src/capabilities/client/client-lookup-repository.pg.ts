import { Database, clientsTable } from "@recount/db";
import { ClientNotFoundError } from "@recount/domain/client";
import { ClientLookupRepository } from "@recount/domain/client/operations";
import { ClientId, WorkspaceActor } from "@recount/kernel";
import { and, eq, inArray } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { ClientRow } from "./client-row.ts";

export const clientLookupRepositoryPgLayer = Layer.effect(
  ClientLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getClientById = SqlSchema.findOneOption({
      Request: ClientId,
      Result: ClientRow,
      execute: (clientId) =>
        database.drizzle
          .select()
          .from(clientsTable)
          .where(
            and(
              eq(clientsTable.id, clientId),
              eq(clientsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .limit(1)
          .execute(),
    });

    const listClientsByIds = SqlSchema.findAll({
      Request: Schema.Array(ClientId),
      Result: ClientRow,
      execute: (clientIds) =>
        database.drizzle
          .select()
          .from(clientsTable)
          .where(
            and(
              inArray(clientsTable.id, clientIds),
              eq(clientsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .execute(),
    });

    return ClientLookupRepository.of({
      getById: Effect.fn("ClientLookupRepository.getById")(function* (id) {
        return yield* getClientById(id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(() => new ClientNotFoundError({ clientId: id }))
          )
        );
      }),
      listByIds: Effect.fn("ClientLookupRepository.listByIds")(function* (ids) {
        if (ids.length === 0) {
          return [];
        }

        return yield* listClientsByIds(ids).pipe(Effect.orDie);
      }),
    });
  })
);
