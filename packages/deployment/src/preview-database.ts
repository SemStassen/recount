import * as Planetscale from "@alchemy.run/planetscale";
import * as Alchemy from "alchemy";
import * as Output from "alchemy/Output";
import { Resource } from "alchemy/Resource";
import { Effect } from "effect";
import type { Redacted } from "effect";

import {
  applicationRoleInheritedRoles,
  databaseId,
} from "./planetscale-database.ts";
import { previewDatabaseName, productionStage } from "./stage.ts";

interface PreviewDatabaseProps {
  /** Connection to the cluster's `postgres` database with CREATEDB. */
  readonly adminConnectionUrl: Redacted.Redacted;
  /** Logical database name, unique per preview stage. */
  readonly name: string;
}

/**
 * One logical database on the production cluster. Reconcile creates and
 * seeds it when missing and applies the application migrations on every
 * deploy; delete drops it.
 */
export type PreviewDatabase = Resource<
  "Recount.PreviewDatabase",
  PreviewDatabaseProps,
  { readonly name: string }
>;

export const PreviewDatabase = Resource<PreviewDatabase>(
  "Recount.PreviewDatabase"
);

// Each preview gets its own logical database `pr_<n>` on the
// production node, so previews add no PlanetScale cost.
export const previewDatabaseOrigin = Effect.gen(function* () {
  const stack = yield* Alchemy.Stack;

  const database = yield* Planetscale.PostgresDatabase.ref(databaseId, {
    stage: productionStage,
  });

  // Creates, migrates and seeds the preview database.
  const adminRole = yield* Planetscale.PostgresRole("database-preview-role", {
    database,
    inheritedRoles: ["postgres"],
  });

  const applicationRole = yield* Planetscale.PostgresRole(
    "database-preview-application-role",
    { database, inheritedRoles: applicationRoleInheritedRoles }
  );

  const previewDatabase = yield* PreviewDatabase("preview-database", {
    adminConnectionUrl: adminRole.connectionUrl,
    name: previewDatabaseName(stack.stage),
  });

  return Output.all(applicationRole.origin, previewDatabase.name).pipe(
    Output.map(([origin, name]) => ({ ...origin, database: name }))
  );
});
