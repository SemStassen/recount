/// <reference types="emscripten" />

import * as NodeServices from "@effect/platform-node/NodeServices";
import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import { inject } from "@effect/vitest";
import { MemoryFS } from "@electric-sql/pglite";
import { Transaction } from "@recount/kernel";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import {
  Context,
  Effect,
  FileSystem,
  Function,
  Layer,
  Path,
  Schema,
} from "effect";
import { Pool } from "pg";

import { Database } from "../../src/database.ts";
import { PgPool } from "../../src/pg-pool.ts";
import {
  afterCommitPgLayer,
  transactionPgLayer,
} from "../../src/transaction.pg.ts";

// Read once for each test file. Each database copies these bytes into its own filesystem.
const migratedData = await Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = inject("pgliteDataDirectory");

  const directories = ["/pglite/data"];

  const files: Array<{ readonly path: string; readonly bytes: Uint8Array }> =
    [];

  for (const entry of yield* fileSystem.readDirectory(source, {
    recursive: true,
  })) {
    const target = `/pglite/data/${entry}`;
    const info = yield* fileSystem.stat(path.join(source, entry));

    if (info.type === "Directory") {
      directories.push(target);
    } else {
      files.push({
        path: target,
        bytes: yield* fileSystem.readFile(path.join(source, entry)),
      });
    }
  }

  return { directories, files };
}).pipe(Effect.provide(NodeServices.layer), Effect.runPromise);

class MigratedMemoryFS extends MemoryFS {
  override async initialSyncFs() {
    if (this.pg === undefined) {
      throw new Error("PGlite restores its filesystem only after mounting it.");
    }

    const fs = this.pg.Module.FS;

    for (const directory of migratedData.directories) {
      fs.mkdirTree(directory);
    }

    // Copy the shared bytes. Postgres writes must not reach other tests.
    for (const file of migratedData.files) {
      fs.writeFile(file.path, file.bytes);
    }

    await Promise.resolve();
  }
}

const InPgliteTransaction = Context.Reference<boolean>(
  "@recount/db/tests/InPgliteTransaction",
  { defaultValue: () => false }
);

// PGlite has one connection, so it runs concurrent transactions one after the
// other. A race test would pass without a race, so it fails here instead.
const pgliteTransactionLayer = Layer.effect(
  Transaction,
  Effect.gen(function* () {
    const transaction = yield* Transaction;

    let hasOpenTransaction = false;

    return Transaction.of({
      withTransaction: (workspaceId) =>
        Effect.fnUntraced(function* <A, E, R>(effect: Effect.Effect<A, E, R>) {
          const runTransaction = transaction.withTransaction(workspaceId);

          // The SQL layer rejects a nested call with its own message.
          if (yield* InPgliteTransaction) {
            return yield* runTransaction(effect);
          }

          if (hasOpenTransaction) {
            return yield* Effect.die(
              new Error(
                "This test runs transactions at the same time, which PGlite cannot do. Run it on postgresDatabaseLayer."
              )
            );
          }

          hasOpenTransaction = true;

          return yield* runTransaction(
            Effect.provideService(effect, InPgliteTransaction, true)
          ).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                hasOpenTransaction = false;
              })
            )
          );
        }),
    });
  })
).pipe(Layer.provide(transactionPgLayer));

const pglitePgPoolLayer = Layer.effect(
  PgPool,
  Effect.gen(function* () {
    const { pglite } = yield* PgliteClient.PgliteClient;

    const runQuery = async (
      text: string | { text: string; values?: ReadonlyArray<unknown> },
      values?: ReadonlyArray<unknown>
    ) => {
      const queryText = Schema.is(Schema.String)(text) ? text : text.text;
      const queryValues = Schema.is(Schema.String)(text) ? values : text.values;

      const result = await pglite.query(
        queryText,
        queryValues ? [...queryValues] : undefined
      );

      return {
        rows: result.rows,
        rowCount: result.affectedRows ?? result.rows.length,
      };
    };

    const pool = new Pool();

    Object.defineProperties(pool, {
      connect: {
        value: async () => {
          await pglite.waitReady;

          return { query: runQuery, release: Function.constVoid };
        },
      },
      query: { value: runQuery },
      end: {
        value: async () => {
          await pglite.waitReady;
        },
      },
    });

    return PgPool.of(pool);
  })
);

/**
 * Provides a fresh, migrated `Database` and `PgPool` on its own PGlite, and the real SQL
 * `Transaction` and `AfterCommit`. Each acquisition owns its database and closes it with the
 * surrounding scope. Tests share no state. A test that runs two transactions
 * at the same time fails; `PgPool` also shares this single PGlite connection, so
 * tests with concurrent Better Auth transactions must run on `postgresDatabaseLayer`.
 *
 * The package's Vitest config lists `pglite-setup.ts` as global setup.
 */
export const pgliteDatabaseLayer = Layer.mergeAll(
  pgliteTransactionLayer,
  afterCommitPgLayer,
  pglitePgPoolLayer
).pipe(
  Layer.provideMerge(
    Database.layerFromDrizzle(PgliteDrizzle.makeWithDefaults())
  ),
  Layer.provide(
    Layer.unwrap(
      Effect.sync(() => PgliteClient.layer({ fs: new MigratedMemoryFS() }))
    )
  )
);
