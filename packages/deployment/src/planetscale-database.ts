import * as Planetscale from "@alchemy.run/planetscale";
import { migrationsTable } from "@recount/db";
import * as Alchemy from "alchemy";
import { Effect } from "effect";

export const databaseId = "database";

// PlanetScale's `eu-central` runs in AWS eu-central-1. A Worker placed there makes each query a
// short round trip, which matters most for a transaction of many queries, such as an Import.
export const databasePlacement = { region: "aws:eu-central-1" };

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
    { database, inheritedRoles: ["postgres"] }
  ).pipe(Alchemy.RemovalPolicy.retain());

  return applicationRole.origin;
});
