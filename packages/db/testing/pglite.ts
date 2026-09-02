import { fileURLToPath } from "node:url";

import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import { migrate } from "drizzle-orm/effect-pglite/migrator";
import { Effect, Layer } from "effect";

import { Database, DatabaseTransactionLayer } from "../src/client.ts";

const migrationsFolder = fileURLToPath(
  new URL("../migrations", import.meta.url)
);

/**
 * Provides a migrated `Database` backed by PGlite.
 *
 * The layer owns the PGlite connection. It closes the database when the
 * surrounding Effect scope ends.
 */
export const pgliteDatabaseLayer = (
  options: PgliteClient.PgliteClientConfig.Create = {}
) => {
  const databaseLayer = Database.layerFromDrizzle(
    Effect.gen(function* () {
      const drizzle = yield* PgliteDrizzle.makeWithDefaults();

      yield* migrate(drizzle, {
        migrationsFolder,
        migrationsTable: "__drizzle_migrations__",
      });

      return drizzle;
    })
  ).pipe(Layer.provide(PgliteClient.layer(options)));

  return Layer.merge(
    databaseLayer,
    DatabaseTransactionLayer.pipe(Layer.provide(databaseLayer))
  );
};
