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
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ActiveWorkspaceMemberView = Schema.Struct({
  ...ActiveWorkspaceMember.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

const ImportedWorkspaceMemberView = Schema.Struct({
  ...ImportedWorkspaceMember.fields,
  emails: Schema.Array(EmailAddress),
  createdAt: Schema.DateTimeUtcFromDate,
});

const WorkspaceMemberView = Schema.Union([
  ActiveWorkspaceMemberView,
  ImportedWorkspaceMemberView,
]);

type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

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

      // A second query rather than a join, which would repeat a Member's row for each of its links.
      const withLinkEmails = (
        workspaceMembers: ReadonlyArray<
          typeof workspaceMembersTable.$inferSelect
        >
      ) =>
        database.drizzle
          .select({
            workspaceMemberId: workspaceMemberLinksTable.workspaceMemberId,
            email: workspaceMemberLinksTable.email,
          })
          .from(workspaceMemberLinksTable)
          .where(
            and(
              eq(
                workspaceMemberLinksTable.workspaceId,
                workspaceActor.workspaceId
              ),
              inArray(
                workspaceMemberLinksTable.workspaceMemberId,
                workspaceMembers.map((workspaceMember) => workspaceMember.id)
              ),
              isNotNull(workspaceMemberLinksTable.email)
            )
          )
          .orderBy(workspaceMemberLinksTable.email)
          .execute()
          .pipe(
            Effect.map((links) =>
              workspaceMembers.map((workspaceMember) =>
                workspaceMember.status === "imported"
                  ? {
                      ...workspaceMember,
                      emails: links
                        .filter(
                          (link) =>
                            link.workspaceMemberId === workspaceMember.id
                        )
                        .map((link) => link.email),
                    }
                  : workspaceMember
              )
            )
          );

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
            .execute()
            .pipe(Effect.flatMap(withLinkEmails)),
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
            .execute()
            .pipe(Effect.flatMap(withLinkEmails)),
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
