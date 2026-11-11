import {
  Database,
  usersTable,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
} from "@recount/domain/workspace-member";
import { EmailAddress, WorkspaceActor } from "@recount/kernel";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { Array, Context, Effect, Layer, Schema, Struct } from "effect";
import { SqlSchema } from "effect/sql";

const ActiveWorkspaceMemberView = Schema.Struct({
  ...ActiveWorkspaceMember.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

const InactiveWorkspaceMemberView = Schema.Struct({
  ...Struct.omit(InactiveWorkspaceMember.fields, ["userId"]),
  emails: Schema.Array(EmailAddress),
  createdAt: Schema.DateTimeUtcFromDate,
});

const WorkspaceMemberView = Schema.Union([
  ActiveWorkspaceMemberView,
  InactiveWorkspaceMemberView,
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

      // Separate queries rather than joins, which would repeat a Member's row for each of its emails.
      const listInactiveWorkspaceMemberLinkEmails = database.drizzle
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
            eq(workspaceMembersTable.status, "inactive"),
            isNotNull(workspaceMemberLinksTable.email)
          )
        )
        .orderBy(workspaceMemberLinksTable.email)
        .execute();

      const listInactiveWorkspaceMemberUserEmails = database.drizzle
        .select({
          workspaceMemberId: workspaceMembersTable.id,
          email: sql<string>`lower(${usersTable.email})`,
        })
        .from(workspaceMembersTable)
        .innerJoin(usersTable, eq(usersTable.id, workspaceMembersTable.userId))
        .where(
          and(
            eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId),
            eq(workspaceMembersTable.status, "inactive")
          )
        )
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
                Effect.all(
                  [
                    listInactiveWorkspaceMemberUserEmails,
                    listInactiveWorkspaceMemberLinkEmails,
                  ],
                  { concurrency: 1 }
                ).pipe(
                  Effect.map(Array.flatten),
                  Effect.map((emails) =>
                    workspaceMembers.map((workspaceMember) =>
                      workspaceMember.status === "inactive"
                        ? {
                            ...workspaceMember,
                            emails: Array.dedupe(
                              emails
                                .filter(
                                  (email) =>
                                    email.workspaceMemberId ===
                                    workspaceMember.id
                                )
                                .map(({ email }) => email)
                            ),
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
