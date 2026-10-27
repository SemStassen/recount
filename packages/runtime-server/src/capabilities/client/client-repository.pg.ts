import { Database, clientsTable, projectsTable } from "@recount/db";
import { ClientInUseError, ClientNotFoundError } from "@recount/domain/client";
import { ClientRepository, ClientRow } from "@recount/domain/client/ports";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq, notExists } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const ClientRepositoryPgLayer = Layer.effect(
  ClientRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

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

    const updateClient = SqlSchema.findOneOption({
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

    const deleteUnusedClient = SqlSchema.findOneOption({
      Request: ClientRow.fields.id,
      Result: ClientRow,
      execute: (clientId) =>
        database.drizzle
          .delete(clientsTable)
          .where(
            and(
              eq(clientsTable.id, clientId),
              eq(clientsTable.workspaceId, workspaceActor.workspaceId),
              notExists(
                database.drizzle
                  .select({ id: projectsTable.id })
                  .from(projectsTable)
                  .where(
                    and(
                      eq(projectsTable.clientId, clientsTable.id),
                      eq(projectsTable.workspaceId, clientsTable.workspaceId)
                    )
                  )
              )
            )
          )
          .returning()
          .execute(),
    });

    const findClientId = SqlSchema.findOneOption({
      Request: ClientRow.fields.id,
      Result: Schema.Struct({ id: ClientRow.fields.id }),
      execute: (clientId) =>
        database.drizzle
          .select({ id: clientsTable.id })
          .from(clientsTable)
          .where(
            and(
              eq(clientsTable.id, clientId),
              eq(clientsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .execute(),
    });

    return ClientRepository.of({
      insert: Effect.fn("ClientRepository.insert")(function* (client) {
        return yield* insertClient(client).pipe(Effect.orDie);
      }),
      update: Effect.fn("ClientRepository.update")(function* (client) {
        return yield* updateClient({
          clientId: client.id,
          values: client,
        }).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new ClientNotFoundError({ clientId: client.id })
            )
          )
        );
      }),
      delete: Effect.fn("ClientRepository.delete")(function* (client) {
        const deleted = yield* deleteUnusedClient(client.id).pipe(Effect.orDie);

        if (Option.isSome(deleted)) {
          return yield* Effect.void;
        }

        const remaining = yield* findClientId(client.id).pipe(Effect.orDie);

        return yield* Option.isSome(remaining)
          ? new ClientInUseError({ clientId: client.id })
          : new ClientNotFoundError({ clientId: client.id });
      }),
    });
  })
);
