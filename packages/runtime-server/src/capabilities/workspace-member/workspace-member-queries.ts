import { Database, workspaceMembersTable } from "@recount/db";
import {
  ActiveWorkspaceMember,
  ImportedWorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import { WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ActiveWorkspaceMemberView = Schema.Struct({
  ...ActiveWorkspaceMember.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

const WorkspaceMemberView = Schema.Union([
  ActiveWorkspaceMemberView,
  Schema.Struct({
    ...ImportedWorkspaceMember.fields,
    createdAt: Schema.DateTimeUtcFromDate,
  }),
]);

type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

interface WorkspaceMemberQueriesShape {
  /** The acting Member, which is always Active. */
  readonly getSelf: Effect.Effect<typeof ActiveWorkspaceMemberView.Type>;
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

      const getSelfWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Void,
        Result: ActiveWorkspaceMemberView,
        execute: () =>
          database.drizzle
            .select()
            .from(workspaceMembersTable)
            .where(
              and(
                eq(
                  workspaceMembersTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(workspaceMembersTable.id, workspaceActor.workspaceMemberId)
              )
            )
            .limit(1)
            .execute(),
      });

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
            .select()
            .from(workspaceMembersTable)
            .where(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId)
            )
            .execute(),
      });

      return WorkspaceMemberQueries.of({
        getSelf: getSelfWorkspaceMember().pipe(
          Effect.orDie,
          Effect.withSpan("WorkspaceMemberQueries.getSelf")
        ),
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
