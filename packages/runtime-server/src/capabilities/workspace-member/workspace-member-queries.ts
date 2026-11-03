import { Database, workspaceMembersTable } from "@recount/db";
import {
  WorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import { WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const WorkspaceMemberView = Schema.Struct({
  ...WorkspaceMember.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

interface WorkspaceMemberQueriesShape {
  readonly getById: (
    id: WorkspaceMemberId
  ) => Effect.Effect<WorkspaceMemberView, WorkspaceMemberNotFoundError>;
  readonly list: Effect.Effect<ReadonlyArray<WorkspaceMemberView>>;
}

export class WorkspaceMemberQueries extends Context.Service<
  WorkspaceMemberQueries,
  WorkspaceMemberQueriesShape
>()("@recount/runtime-server/workspace-member/WorkspaceMemberQueries") {
  static readonly layer = Layer.effect(
    WorkspaceMemberQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const getWorkspaceMember = SqlSchema.findOneOption({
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
              avatarFileId: workspaceMembersTable.avatarFileId,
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
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () =>
                  new WorkspaceMemberNotFoundError({
                    workspaceMemberId: id,
                  })
              )
            )
          );
        }),
        list: listWorkspaceMembers().pipe(
          Effect.orDie,
          Effect.withSpan("WorkspaceMemberQueries.list")
        ),
      });
    })
  );
}
