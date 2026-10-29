import { PgClient } from "@effect/sql-pg";
import { inject } from "@effect/vitest";
import { generateUuid } from "@recount/kernel";
import { Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import { Database } from "../../src/database.ts";
import { transactionPgLayer } from "../../src/transaction.pg.ts";
import { postgresServer, postgresUrl } from "./postgres-server.ts";

const port = inject("postgresPort");

const adminSql = Effect.fnUntraced(
  function* (statement: string) {
    const sql = yield* SqlClient.SqlClient;

    yield* sql.unsafe(statement);
  },
  Effect.provide(PgClient.layer({ url: postgresUrl(port, "postgres") })),
  Effect.orDie
);

export const postgresDatabaseLayer = transactionPgLayer.pipe(
  Layer.provideMerge(
    Layer.unwrap(
      Effect.gen(function* () {
        const database = `test_${generateUuid().replaceAll("-", "")}`;

        yield* Effect.acquireRelease(
          adminSql(
            `create database ${database} template ${postgresServer.templateDatabase}`
          ),
          () => adminSql(`drop database ${database} with (force)`)
        );

        return Database.layer({
          connectionString: postgresUrl(port, database),
        });
      })
    )
  )
);
