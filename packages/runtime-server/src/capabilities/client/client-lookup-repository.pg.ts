import { Database, clientsTable } from "@recount/db";
import {
  ClientLookupRepository,
  ClientNotFoundError,
} from "@recount/domain/client";
import { ClientRow } from "@recount/domain/client/ports";
import { ClientId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

export const clientLookupRepositoryPgLayer = Layer.effect(
  ClientLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const getClientById = SqlSchema.findOneOption({
      Request: ClientId,
      Result: ClientRow,
      execute: (clientId) =>
        database.drizzle
          .select()
          .from(clientsTable)
          .where(eq(clientsTable.id, clientId))
          .limit(1)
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
    });
  })
);
