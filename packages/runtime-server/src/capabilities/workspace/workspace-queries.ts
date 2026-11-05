import {
  Database,
  DatabaseScope,
  withDatabaseScope,
  workspaceMembersTable,
  workspacesTable,
} from "@recount/db";
import { Workspace } from "@recount/domain/workspace";
import { UserId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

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
        Result: Workspace,
        execute: (userId) =>
          database.drizzle
            .select({
              id: workspacesTable.id,
              name: workspacesTable.name,
              slug: workspacesTable.slug,
              logoFileId: workspacesTable.logoFileId,
            })
            .from(workspacesTable)
            .innerJoin(
              workspaceMembersTable,
              eq(workspaceMembersTable.workspaceId, workspacesTable.id)
            )
            .where(eq(workspaceMembersTable.userId, userId))
            .execute(),
      });

      return WorkspaceQueries.of({
        listForUser: Effect.fn("WorkspaceQueries.listForUser")(
          function* (userId) {
            return yield* listWorkspacesForUser(userId).pipe(
              Effect.orDie,
              withDatabaseScope(DatabaseScope.cases.User.make({ userId }))
            );
          }
        ),
      });
    })
  );
}
