import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import { migrate } from "drizzle-orm/effect-pglite/migrator";
import { Effect, Layer } from "effect";

import { Database } from "../../src/database.ts";
import { TransactionPgLayer } from "../../src/transaction.pg.ts";

const migrationsFolder = `${import.meta.dirname}/../../migrations`;

// Cache only immutable database bytes. The template connection closes before its image is returned.
const migratedSnapshot = Effect.runSync(
  Effect.cached(
    Effect.gen(function* () {
      const drizzle = yield* PgliteDrizzle.makeWithDefaults();

      yield* migrate(drizzle, {
        migrationsFolder,
        migrationsTable: "__drizzle_migrations__",
      });

      const client = yield* PgliteClient.PgliteClient;

      return yield* client.dumpDataDir("none");
    }).pipe(Effect.provide(PgliteClient.layer()))
  )
);

const snapshotClientLayer = Layer.unwrap(
  migratedSnapshot.pipe(
    Effect.map((loadDataDir) => PgliteClient.layer({ loadDataDir }))
  )
);

const databaseLayer = Database.layerFromDrizzle(
  PgliteDrizzle.makeWithDefaults()
).pipe(Layer.provideMerge(snapshotClientLayer));

/**
 * Provides a fresh `Database` backed by a migrated PGlite image, with the
 * Effect SQL client it runs on.
 *
 * The layer owns the PGlite connection. It closes the database when the
 * surrounding Effect scope ends. Provide it inside each test for fresh state;
 * a suite-level `layer(...)` block deliberately shares the acquired database.
 * Acquisitions reuse immutable snapshot bytes, never a live connection.
 */
export const pgliteDatabaseLayer = TransactionPgLayer.pipe(
  Layer.provideMerge(databaseLayer)
);
