import {
  Database,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  ActiveWorkspaceMember,
  ImportedWorkspaceMember,
} from "@recount/domain/workspace-member";
import { EmailAddress, WorkspaceActor } from "@recount/kernel";
import { and, eq, isNotNull } from "drizzle-orm";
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

      // A separate query rather than a join, which would repeat a Member's row for each of its links.
      // Distinct, because two sources often hold the same email for one person.
      const listImportedWorkspaceMemberEmails = database.drizzle
        .selectDistinct({
          workspaceMemberId: workspaceMemberLinksTable.workspaceMemberId,
          email: workspaceMemberLinksTable.email,
        })
        .from(workspaceMemberLinksTable)
        .innerJoin(
          workspaceMembersTable,
          and(
            eq(
              workspaceMembersTable.id,
              workspaceMemberLinksTable.workspaceMemberId
            ),
            eq(
              workspaceMembersTable.workspaceId,
              workspaceMemberLinksTable.workspaceId
            )
          )
        )
        .where(
          and(
            eq(
              workspaceMemberLinksTable.workspaceId,
              workspaceActor.workspaceId
            ),
            eq(workspaceMembersTable.status, "imported"),
            isNotNull(workspaceMemberLinksTable.email)
          )
        )
        .orderBy(workspaceMemberLinksTable.email)
        .execute();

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
            .pipe(
              Effect.flatMap((workspaceMembers) =>
                listImportedWorkspaceMemberEmails.pipe(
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
                )
              )
            ),
      });

      return WorkspaceMemberQueries.of({
        getSelf: getSelfWorkspaceMember().pipe(
          Effect.orDie,
          Effect.withSpan("WorkspaceMemberQueries.getSelf")
        ),
        list: listWorkspaceMembers().pipe(
          Effect.orDie,
          Effect.withSpan("WorkspaceMemberQueries.list")
        ),
      });
    })
  );
}
