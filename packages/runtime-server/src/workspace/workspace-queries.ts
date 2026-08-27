import { Database, workspaceMembersTable, workspacesTable } from "@recount/db";
import type { RepositoryError } from "@recount/kernel";
import { UserId, WorkspaceId } from "@recount/kernel";
import { Workspace } from "@recount/workspace";
import { and, eq } from "drizzle-orm";
import type { Option } from "effect";
import { Effect, Context, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapSqlSchemaErrors } from "#sql-errors.ts";

interface WorkspaceQueriesShape {
  readonly findByIdForUser: (params: {
    workspaceId: WorkspaceId;
    userId: UserId;
  }) => Effect.Effect<Option.Option<Workspace>, RepositoryError.Unexpected>;
  readonly listForUser: (
    userId: UserId
  ) => Effect.Effect<ReadonlyArray<Workspace>, RepositoryError.Unexpected>;
}

export class WorkspaceQueries extends Context.Service<
  WorkspaceQueries,
  WorkspaceQueriesShape
>()("@recount/runtime-server/WorkspaceQueries") {
  static readonly layer = Layer.effect(
    WorkspaceQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const findWorkspaceByIdForUser = SqlSchema.findOneOption({
        Request: Schema.Struct({ workspaceId: WorkspaceId, userId: UserId }),
        Result: Workspace,
        execute: ({ workspaceId, userId }) =>
          database.drizzle
            .select({
              id: workspacesTable.id,
              name: workspacesTable.name,
              slug: workspacesTable.slug,
            })
            .from(workspacesTable)
            .innerJoin(
              workspaceMembersTable,
              eq(workspaceMembersTable.workspaceId, workspacesTable.id)
            )
            .where(
              and(
                eq(workspacesTable.id, workspaceId),
                eq(workspaceMembersTable.userId, userId)
              )
            )
            .limit(1)
            .execute(),
      });

      const listWorkspacesForUser = SqlSchema.findAll({
        Request: UserId,
        Result: Workspace,
        execute: (userId) =>
          database.drizzle
            .select({
              id: workspacesTable.id,
              name: workspacesTable.name,
              slug: workspacesTable.slug,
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
        findByIdForUser: Effect.fn("WorkspaceQueries.findByIdForUser")(
          function* (params) {
            return yield* findWorkspaceByIdForUser(params).pipe(
              mapSqlSchemaErrors
            );
          }
        ),
        listForUser: Effect.fn("WorkspaceQueries.listForUser")(
          function* (userId) {
            return yield* listWorkspacesForUser(userId).pipe(
              mapSqlSchemaErrors
            );
          }
        ),
      });
    })
  );
}
