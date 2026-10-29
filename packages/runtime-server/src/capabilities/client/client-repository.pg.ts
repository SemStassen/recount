import { Database, clientsTable, isConstraintError } from "@recount/db";
import { ClientInUseError, ClientNotFoundError } from "@recount/domain/client";
import { ClientRepository, ClientRow } from "@recount/domain/client/ports";
import { ClientId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const clientRepositoryPgLayer = Layer.effect(
  ClientRepository,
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
          .for("no key update")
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
          hourlyRate: ClientRow.fields.hourlyRate,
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
          .execute(),
    });

    return ClientRepository.of({
      getById: Effect.fn("ClientRepository.getById")(function* (id) {
        return yield* getClientById(id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(() => new ClientNotFoundError({ clientId: id }))
          )
        );
      }),
      insert: Effect.fn("ClientRepository.insert")(function* (client) {
        return yield* insertClient(client).pipe(Effect.orDie);
      }),
      update: Effect.fn("ClientRepository.update")(function* (client) {
        return yield* updateClient({
          clientId: client.id,
          values: client,
        }).pipe(Effect.orDie);
      }),
      delete: Effect.fn("ClientRepository.delete")(function* (client) {
        return yield* deleteClient(client.id).pipe(
          Effect.catchIf(
            isConstraintError,
            () => Effect.fail(new ClientInUseError({ clientId: client.id })),
            Effect.die
          )
        );
      }),
    });
  })
);
