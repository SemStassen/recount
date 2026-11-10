import {
  Database,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  ActiveWorkspaceMember,
  ImportedWorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import {
  EmailAddress,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, eq, getTableColumns, isNotNull, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ActiveWorkspaceMemberView = Schema.Struct({
  ...ActiveWorkspaceMember.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

const ImportedWorkspaceMemberView = Schema.Struct({
  ...ImportedWorkspaceMember.fields,
  email: Schema.NullOr(EmailAddress),
  createdAt: Schema.DateTimeUtcFromDate,
});

const WorkspaceMemberView = Schema.Union([
  ActiveWorkspaceMemberView,
  ImportedWorkspaceMemberView,
]);

type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

// A subquery, not a join: a Member can have several Workspace Member Links, which would repeat its row.
const workspaceMemberViewColumns = {
  ...getTableColumns(workspaceMembersTable),
  email: sql<
    string | null
  >`(${sql`select ${workspaceMemberLinksTable.email} from ${workspaceMemberLinksTable} where ${and(eq(workspaceMemberLinksTable.workspaceMemberId, workspaceMembersTable.id), isNotNull(workspaceMemberLinksTable.email))} limit 1`})`,
};

interface WorkspaceMemberQueriesShape {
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

      const getSelfActiveWorkspaceMember = SqlSchema.findOne({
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
            .select(workspaceMemberViewColumns)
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
            .select(workspaceMemberViewColumns)
            .from(workspaceMembersTable)
            .where(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId)
            )
            .execute(),
      });

      return WorkspaceMemberQueries.of({
        getSelf: getSelfActiveWorkspaceMember().pipe(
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
