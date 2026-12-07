import { PgClient } from "@effect/sql-pg";
import { inject } from "@effect/vitest";
import { generateUuid } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Effect, Layer, Schedule } from "effect";
import { SqlClient } from "effect/sql";

import { Database } from "../../src/database.ts";
import { PgPool } from "../../src/pg-pool.ts";
import {
  afterCommitPgLayer,
  transactionPgLayer,
} from "../../src/transaction.pg.ts";
import { postgresServer, postgresUrl } from "./postgres-server.ts";

const postgres = inject("postgres");

const maintenanceSql = Effect.fnUntraced(
  function* (_port: number, statement: string) {
    const sqlClient = yield* SqlClient.SqlClient;

    yield* sqlClient.unsafe(statement);
  },
  (effect, port) =>
    effect.pipe(
      Effect.provide(PgClient.layer({ url: postgresUrl(port, "postgres") }))
    ),
  Effect.orDie
);

/** The URL of a new copy of the migrated template database on native PostgreSQL. The copy is dropped when the surrounding scope closes. */
export const postgresTestDatabaseUrl = Effect.gen(function* () {
  if (postgres.status === "unavailable") {
    return yield* Effect.die(new Error(postgres.reason));
  }

  const { port } = postgres;
  const database = `test_${generateUuid().replaceAll("-", "")}`;

  yield* Effect.acquireRelease(
    maintenanceSql(
      port,
      `create database ${database} template ${postgresServer.templateDatabase}`
    ),
    () => maintenanceSql(port, `drop database ${database} with (force)`)
  );

  return postgresUrl(port, database);
});

/**
 * Provides a `Database` and `PgPool` on its own copy of the migrated template database on
 * native PostgreSQL, and the real SQL `Transaction` and `AfterCommit`. The copy is dropped when
 * the surrounding scope closes.
 */
export const postgresDatabaseLayer = Layer.merge(
  transactionPgLayer,
  afterCommitPgLayer
).pipe(
  Layer.provideMerge(
    Layer.unwrap(
      Effect.map(postgresTestDatabaseUrl, (connectionString) =>
        Layer.merge(
          Database.layer({ connectionString }),
          PgPool.layer({ connectionString })
        )
      )
    )
  )
);

/** Polls until this many transactions wait for an advisory lock, such as a Workspace's write order. */
export const untilAdvisoryLockWaiters = Effect.fnUntraced(function* (
  count: number
) {
  const database = yield* Database;

  yield* database.drizzle
    .execute<{ waiting: number }>(
      sql`
        select count(*)::int as waiting from pg_locks
        join pg_database on pg_database.oid = pg_locks.database
        where datname = current_database() and locktype = 'advisory' and not granted
      `,
      "objects"
    )
    .pipe(
      Effect.orDie,
      Effect.repeat({
        schedule: Schedule.spaced("20 millis"),
        until: ([row]) => row?.waiting === count,
      }),
      Effect.timeoutOrElse({
        duration: "5 seconds",
        orElse: () =>
          Effect.die(new Error(`Expected ${count} waiting transactions.`)),
      })
    );
});
