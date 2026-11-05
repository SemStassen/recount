import { describe, expect, it } from "@effect/vitest";
import { generateUuid, WorkspaceId } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Effect } from "effect";

import { DatabaseScope, withDatabaseScope } from "../src/database-scope.ts";
import { Database } from "../src/database.ts";
import { migrationsTable } from "../src/migrations.ts";
import { clientsTable, workspacesTable } from "../src/schema/index.ts";
import { asDatabaseOwner } from "./harness/database-owner.ts";
import { pgliteDatabaseLayer } from "./harness/pglite.ts";

// Tables that hold no Workspace data. Add a table here only when no
// Workspace owns its rows.
const globalTables = new Set([
  migrationsTable,
  "accounts",
  "sessions",
  "user_preferences",
  "users",
  "verifications",
]);

describe("row-level security", () => {
  it.effect("protects every table that is not global with a policy", () =>
    Effect.gen(function* () {
      const database = yield* Database;

      const tables = yield* database.drizzle
        .execute<{
          readonly name: string;
          readonly rowSecurity: boolean;
          readonly policies: number;
        }>(
          sql`
            select
              c.relname as name,
              c.relrowsecurity as "rowSecurity",
              (select count(*)::int from pg_policies p
                where p.schemaname = 'public' and p.tablename = c.relname) as policies
            from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r'
          `,
          "objects"
        )
        .pipe(asDatabaseOwner, Effect.orDie);

      const unprotected = tables
        .filter(
          (table) =>
            !globalTables.has(table.name) &&
            (!table.rowSecurity || table.policies === 0)
        )
        .map((table) => table.name);

      expect(unprotected).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteDatabaseLayer))
  );

  it.effect("runs tests as a role that row-level security applies to", () =>
    Effect.gen(function* () {
      const database = yield* Database;

      const role = yield* database.drizzle
        .execute<{ readonly bypasses: boolean }>(
          sql`select rolsuper or rolbypassrls as bypasses from pg_roles where rolname = current_user`,
          "objects"
        )
        .pipe(Effect.orDie);

      expect(role).toStrictEqual([{ bypasses: false }]);
    }).pipe(Effect.provide(pgliteDatabaseLayer))
  );

  it.effect(
    "shows a scope only its own Workspace and rejects writes to another",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;

        const [ownWorkspaceId, otherWorkspaceId] = [
          WorkspaceId.make(generateUuid()),
          WorkspaceId.make(generateUuid()),
        ];

        yield* database.drizzle
          .insert(workspacesTable)
          .values([
            { id: ownWorkspaceId, name: "Own", slug: `own-${ownWorkspaceId}` },
            {
              id: otherWorkspaceId,
              name: "Other",
              slug: `other-${otherWorkspaceId}`,
            },
          ])
          .execute()
          .pipe(asDatabaseOwner, Effect.orDie);

        const inOwnWorkspace = withDatabaseScope(
          DatabaseScope.cases.Workspace.make({ workspaceId: ownWorkspaceId })
        );

        const listWorkspaceIds = database.drizzle
          .select({ id: workspacesTable.id })
          .from(workspacesTable)
          .execute()
          .pipe(Effect.orDie);

        const unscopedWorkspaceIds = yield* listWorkspaceIds;
        const ownWorkspaceIds = yield* listWorkspaceIds.pipe(inOwnWorkspace);

        expect(unscopedWorkspaceIds).toStrictEqual([]);
        expect(ownWorkspaceIds).toStrictEqual([{ id: ownWorkspaceId }]);

        const crossWorkspaceInsert = yield* database.drizzle
          .insert(clientsTable)
          .values({ workspaceId: otherWorkspaceId, name: "Leaked" })
          .execute()
          .pipe(inOwnWorkspace, Effect.exit);

        expect(crossWorkspaceInsert._tag).toBe("Failure");
      }).pipe(Effect.provide(pgliteDatabaseLayer))
  );
});
