import { Database, clientsTable } from "@recount/db";
import { RepositoryError, WorkspaceActor } from "@recount/kernel";
import { ClientNotFoundError } from "@recount/modules/client";
import {
  ClientRepository,
  ClientRow,
} from "@recount/modules/client/composition";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "#shared/sql-errors.ts";

export const ClientRepositoryLayer = Layer.effect(
  ClientRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const findClientById = SqlSchema.findOneOption({
      Request: ClientRow.fields.id,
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

    const insertClient = SqlSchema.findOne({
      Request: ClientRow,
      Result: ClientRow,
      execute: (client) =>
        database.drizzle
          .insert(clientsTable)
          .values({
            ...client,
            workspaceId: workspaceActor.workspaceId,
          })
          .onConflictDoNothing({ target: clientsTable.id })
          .returning()
          .execute(),
    });

    const updateClient = SqlSchema.findOne({
      Request: Schema.Struct({
        clientId: ClientRow.fields.id,
        values: Schema.Struct({
          name: ClientRow.fields.name,
          archivedAt: ClientRow.fields.archivedAt,
        }),
      }),
      Result: ClientRow,
      execute: ({ clientId, values }) =>
        database.drizzle
          .update(clientsTable)
          .set(values)
          .where(
            and(
              eq(clientsTable.id, clientId),
              eq(clientsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    const deleteClient = SqlSchema.void({
      Request: ClientRow.fields.id,
      execute: (clientId) =>
        database.drizzle
          .delete(clientsTable)
          .where(
            and(
              eq(clientsTable.id, clientId),
              eq(clientsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    return ClientRepository.of({
      findById: Effect.fn("ClientRepository.findById")(function* (clientId) {
        return yield* findClientById(clientId).pipe(mapSqlSchemaErrors);
      }),
      insert: Effect.fn("ClientRepository.insert")(function* (client) {
        return yield* insertClient(client).pipe(
          mapFindOneErrors({
            onEmptyResult: (e) =>
              new RepositoryError.Unexpected({
                cause: e,
              }),
          })
        );
      }),
      update: Effect.fn("ClientRepository.update")(function* (client) {
        return yield* updateClient({
          clientId: client.id,
          values: {
            name: client.name,
            archivedAt: client.archivedAt,
          },
        }).pipe(
          mapFindOneErrors({
            onEmptyResult: () =>
              new ClientNotFoundError({ clientId: client.id }),
          })
        );
      }),
      delete: Effect.fn("ClientRepository.delete")(function* (client) {
        yield* deleteClient(client.id).pipe(mapSqlSchemaErrors);
      }),
    });
  })
);
