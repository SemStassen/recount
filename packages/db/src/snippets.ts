import { sql } from "drizzle-orm";
import { pgPolicy, uuid, timestamp } from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { currentScopeId } from "./database-scope.ts";

export const primaryIdColumn = () => ({
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
});

export const metadataColumns = () => ({
  createdAt: timestamp("created_at", {
    withTimezone: true,
    precision: 0,
  })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", {
    withTimezone: true,
    precision: 0,
  })
    .defaultNow()
    // oxlint-disable-next-line effecttsgo/global-date -- Drizzle runs this hook outside Effect.
    .$onUpdate(() => new Date())
    .notNull(),
});

/**
 * Limits a Workspace-scoped table to the rows of the Workspace scope, for reads
 * and writes. A test fails for a table without a policy.
 */
export const workspacePolicy = (table: string, workspaceId: AnyPgColumn) =>
  pgPolicy(`${table}_workspace_policy`, {
    using: sql`${workspaceId} = ${currentScopeId("Workspace")}`,
    withCheck: sql`${workspaceId} = ${currentScopeId("Workspace")}`,
  });
