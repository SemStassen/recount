import { Database, clientsTable } from "@recount/db";
import { ClientId, WorkspaceActor } from "@recount/kernel";
import {
  ClientLookupRepository,
  ClientNotFoundError,
} from "@recount/modules/client";
import { ClientRow } from "@recount/modules/client/composition";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

export const ClientLookupRepositoryLayer = Layer.effect(
  ClientLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getClientById = SqlSchema.findOne({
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
          .for("update")
          .execute(),
    });

    return ClientLookupRepository.of({
      getById: Effect.fn("ClientLookupRepository.getById")(function* (id) {
        return yield* getClientById(id).pipe(
          mapFindOneErrors({
            onEmptyResult: () => new ClientNotFoundError({ clientId: id }),
          })
        );
      }),
    });
  })
);
