import { Database, clientsTable } from "@recount/db";
import type { Client } from "@recount/domain/client";
import { ClientNotFoundError } from "@recount/domain/client";
import { ClientRow } from "@recount/domain/client/ports";
import { WorkspaceActor } from "@recount/kernel";
import type { ClientId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface ClientQueriesShape {
  readonly getById: (
    id: ClientId
  ) => Effect.Effect<Client, ClientNotFoundError>;
  readonly list: Effect.Effect<ReadonlyArray<Client>>;
}

export class ClientQueries extends Context.Service<
  ClientQueries,
  ClientQueriesShape
>()("@recount/runtime-server/client/ClientQueries") {
  static readonly layer = Layer.effect(
    ClientQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const workspaceActor = yield* WorkspaceActor;

      const getClient = SqlSchema.findOneOption({
        Request: ClientRow.fields.id,
        Result: ClientRow,
        execute: (id) =>
          database.drizzle
            .select()
            .from(clientsTable)
            .where(
              and(
                eq(clientsTable.id, id),
                eq(clientsTable.workspaceId, workspaceActor.workspaceId)
              )
            )
            .limit(1)
            .execute(),
      });

      const listClients = SqlSchema.findAll({
        Request: Schema.Void,
        Result: ClientRow,
        execute: () =>
          database.drizzle
            .select()
            .from(clientsTable)
            .where(eq(clientsTable.workspaceId, workspaceActor.workspaceId))
            .execute(),
      });

      return ClientQueries.of({
        getById: Effect.fn("ClientQueries.getById")(function* (id) {
          return yield* getClient(id).pipe(
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(() =>
                ClientNotFoundError.make({ clientId: id })
              )
            )
          );
        }),
        list: listClients().pipe(
          Effect.orDie,
          Effect.withSpan("ClientQueries.list")
        ),
      });
    })
  );
}
