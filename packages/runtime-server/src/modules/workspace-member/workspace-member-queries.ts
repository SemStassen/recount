import { Database, workspaceMembersTable } from "@recount/db";
import { WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import type { RepositoryError } from "@recount/kernel";
import {
  WorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/modules/workspace-member";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "#shared/sql-errors.ts";

const WorkspaceMemberView = Schema.Struct({
  ...WorkspaceMember.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

interface WorkspaceMemberQueriesShape {
  readonly getById: (
    id: WorkspaceMemberId
  ) => Effect.Effect<
    WorkspaceMemberView,
    WorkspaceMemberNotFoundError | RepositoryError.Unexpected
  >;
  readonly list: Effect.Effect<
    ReadonlyArray<WorkspaceMemberView>,
    RepositoryError.Unexpected
  >;
}

export class WorkspaceMemberQueries extends Context.Service<
  WorkspaceMemberQueries,
  WorkspaceMemberQueriesShape
>()("@recount/runtime-server/WorkspaceMemberQueries") {
  static readonly layer = Layer.effect(
    WorkspaceMemberQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const getWorkspaceMember = SqlSchema.findOne({
        Request: WorkspaceMemberId,
        Result: WorkspaceMemberView,
        execute: (id) =>
          database.drizzle
            .select()
            .from(workspaceMembersTable)
            .where(
              and(
                eq(
                  workspaceMembersTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(workspaceMembersTable.id, id)
              )
            )
            .limit(1)
            .execute(),
      });

      const listWorkspaceMembers = SqlSchema.findAll({
        Request: Schema.Void,
        Result: WorkspaceMemberView,
        execute: () =>
          database.drizzle
            .select({
              id: workspaceMembersTable.id,
              userId: workspaceMembersTable.userId,
              role: workspaceMembersTable.role,
              username: workspaceMembersTable.username,
              createdAt: workspaceMembersTable.createdAt,
            })
            .from(workspaceMembersTable)
            .where(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId)
            )
            .execute(),
      });

      return WorkspaceMemberQueries.of({
        getById: Effect.fn("WorkspaceMemberQueries.getById")(function* (id) {
          return yield* getWorkspaceMember(id).pipe(
            mapFindOneErrors({
              onEmptyResult: () =>
                new WorkspaceMemberNotFoundError({
                  workspaceMemberId: id,
                }),
            })
          );
        }),
        list: listWorkspaceMembers().pipe(
          mapSqlSchemaErrors,
          Effect.withSpan("WorkspaceMemberQueries.list")
        ),
      });
    })
  );
}
