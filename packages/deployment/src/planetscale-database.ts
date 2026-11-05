import * as Planetscale from "@alchemy.run/planetscale";
import { migrationsTable } from "@recount/db";
import * as Alchemy from "alchemy";
import { Effect } from "effect";

export const databaseId = "database";

/**
 * The application reads and writes all tables, but row-level security still
 * applies to it. The `postgres` role has BYPASSRLS, so the application role
 * must not inherit it. Migrations run as `postgres`, which owns the tables.
 */
export const applicationRoleInheritedRoles: Array<Planetscale.InheritedRole> = [
  "pg_read_all_data",
  "pg_write_all_data",
];

export const migrations = {
  dir: "./packages/db/migrations",
  table: migrationsTable,
};

// One single-node PS-5 database serves production; pull request previews
// add logical databases to it (see preview-database.ts).
export const productionDatabaseOrigin = Effect.gen(function* () {
  const database = yield* Planetscale.PostgresDatabase(databaseId, {
    name: "recount",
    clusterSize: "PS_5",
    majorVersion: "18",
    arch: "arm",
    region: { slug: "eu-central" },
    replicas: 0,
    deletionProtection: true,
    migrations,
  }).pipe(Alchemy.RemovalPolicy.retain());

  const applicationRole = yield* Planetscale.PostgresRole(
    "database-application-role",
    { database, inheritedRoles: applicationRoleInheritedRoles }
  ).pipe(Alchemy.RemovalPolicy.retain());

  return applicationRole.origin;
});
