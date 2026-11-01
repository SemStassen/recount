import { PgClient } from "@effect/sql-pg";
import { inject } from "@effect/vitest";
import { generateUuid } from "@recount/kernel";
import { Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import { Database } from "../../src/database.ts";
import { transactionPgLayer } from "../../src/transaction.pg.ts";
import { postgresServer, postgresUrl } from "./postgres-server.ts";

const port = inject("postgresPort");

const maintenanceSql = Effect.fnUntraced(
  function* (statement: string) {
    const sqlClient = yield* SqlClient.SqlClient;

    yield* sqlClient.unsafe(statement);
  },
  Effect.provide(PgClient.layer({ url: postgresUrl(port, "postgres") })),
  Effect.orDie
);

/**
 * Provides a `Database` on its own copy of the migrated template database on
 * native PostgreSQL, and the real SQL `Transaction`. The copy is dropped when
 * the surrounding scope closes.
 */
export const postgresDatabaseLayer = transactionPgLayer.pipe(
  Layer.provideMerge(
    Layer.unwrap(
      Effect.gen(function* () {
        if (port === undefined) {
          return yield* Effect.die(
            new Error(
              "List @recount/db/tests/harness/postgres-setup as globalSetup in this package's vite.config.ts."
            )
          );
        }

        const database = `test_${generateUuid().replaceAll("-", "")}`;

        yield* Effect.acquireRelease(
          maintenanceSql(
            `create database ${database} template ${postgresServer.templateDatabase}`
          ),
          () => maintenanceSql(`drop database ${database} with (force)`)
        );

        return Database.layer({
          connectionString: postgresUrl(port, database),
        });
      })
    )
  )
);
