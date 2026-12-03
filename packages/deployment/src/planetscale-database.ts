import * as Planetscale from "@alchemy.run/planetscale";
import { migrationsTable } from "@recount/db";
import * as Alchemy from "alchemy";
import { Effect } from "effect";

import { databaseRegion } from "./placement.ts";
import { productionStage } from "./stage.ts";

export const databaseId = "database";

export const migrations = {
  dir: "./packages/db/migrations",
  table: migrationsTable,
};

// One single-node PS-5 database serves production; pull request previews
// add logical databases to it (see preview-database.ts).
export const productionDatabaseOrigin = Effect.gen(function* () {
  const stage = yield* Alchemy.Stage;
  const isProduction = stage === productionStage;

  const database = yield* Planetscale.PostgresDatabase(databaseId, {
    name: "recount",
    clusterSize: "PS_5",
    majorVersion: "18",
    arch: "arm",
    region: databaseRegion,
    replicas: 0,
    deletionProtection: true,
    migrations,
  }).pipe(Alchemy.RemovalPolicy.retain(isProduction));

  const applicationRole = yield* Planetscale.PostgresRole(
    "database-application-role",
    { database, inheritedRoles: ["postgres"] }
  ).pipe(Alchemy.RemovalPolicy.retain(isProduction));

  return applicationRole.origin;
});
