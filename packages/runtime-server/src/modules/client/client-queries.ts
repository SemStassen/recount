import { Database, clientsTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import type { ClientId, RepositoryError } from "@recount/kernel";
import type { Client } from "@recount/modules/client";
import { ClientNotFoundError } from "@recount/modules/client";
import { ClientRow } from "@recount/modules/client/composition";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "#shared/sql-errors.ts";

interface ClientQueriesShape {
  readonly get: (
    id: ClientId
  ) => Effect.Effect<Client, ClientNotFoundError | RepositoryError.Unexpected>;
  readonly list: () => Effect.Effect<
    ReadonlyArray<Client>,
    RepositoryError.Unexpected
  >;
}

export class ClientQueries extends Context.Service<
  ClientQueries,
  ClientQueriesShape
>()("@recount/runtime-server/ClientQueries") {
  static readonly layer = Layer.effect(
    ClientQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const workspaceActor = yield* WorkspaceActor;

      const getClient = SqlSchema.findOne({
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
        get: Effect.fn("ClientQueries.get")(function* (id) {
          return yield* getClient(id).pipe(
            mapFindOneErrors({
              onEmptyResult: () => new ClientNotFoundError({ clientId: id }),
            })
          );
        }),
        list: Effect.fn("ClientQueries.list")(function* () {
          return yield* listClients().pipe(mapSqlSchemaErrors);
        }),
      });
    })
  );
}
