import { inject } from "@effect/vitest";

import { pgliteDatabaseLayer } from "./pglite.ts";
import { postgresDatabaseLayer } from "./postgres.ts";

/**
 * A fresh, migrated `Database` and the real SQL `Transaction` on each
 * acquisition. The global setup of the Vitest project selects the engine:
 * `postgres-setup.ts` gives native PostgreSQL, which has several connections
 * for concurrent transactions. Every other project gets PGlite, which has one.
 */
export const testDatabaseLayer =
  inject("postgresPort") === undefined
    ? pgliteDatabaseLayer
    : postgresDatabaseLayer;
