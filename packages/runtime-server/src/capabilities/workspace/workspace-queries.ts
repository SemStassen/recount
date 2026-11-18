import { Database, workspaceMembersTable, workspacesTable } from "@recount/db";
import type { Workspace } from "@recount/domain/workspace";
import { UserId } from "@recount/kernel";
import { and, eq, getTableColumns } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceRow } from "./workspace-row.ts";

interface WorkspaceQueriesShape {
  readonly listForUser: (
    userId: UserId
  ) => Effect.Effect<ReadonlyArray<Workspace>>;
}

export class WorkspaceQueries extends Context.Service<
  WorkspaceQueries,
  WorkspaceQueriesShape
>()("@recount/runtime-server/workspace/WorkspaceQueries") {
  static readonly layer = Layer.effect(
    WorkspaceQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const listWorkspacesForUser = SqlSchema.findAll({
        Request: UserId,
        Result: WorkspaceRow,
        execute: (userId) =>
          database.drizzle
            .select(getTableColumns(workspacesTable))
            .from(workspacesTable)
            .innerJoin(
              workspaceMembersTable,
              eq(workspaceMembersTable.workspaceId, workspacesTable.id)
            )
            .where(
              and(
                eq(workspaceMembersTable.userId, userId),
                eq(workspaceMembersTable.status, "active")
              )
            )
            .execute(),
      });

      return WorkspaceQueries.of({
        listForUser: Effect.fn("WorkspaceQueries.listForUser")(
          function* (userId) {
            return yield* listWorkspacesForUser(userId).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
