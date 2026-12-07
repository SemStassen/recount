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
import {
  EmailAddress,
  requirePermission,
  WorkspaceActor,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ActiveWorkspaceMemberView = Schema.Struct({
  ...ActiveWorkspaceMember.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

const InactiveWorkspaceMemberView = Schema.Struct({
  ...InactiveWorkspaceMember.fields,
  emails: Schema.Array(EmailAddress),
  createdAt: Schema.DateTimeUtcFromDate,
});

const WorkspaceMemberView = Schema.Union([
  ActiveWorkspaceMemberView,
  InactiveWorkspaceMemberView,
]);

type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

interface WorkspaceMemberQueriesShape {
  readonly getSelf: Effect.Effect<
    typeof ActiveWorkspaceMemberView.Type,
    AuthorizationError
  >;
  readonly list: Effect.Effect<
    ReadonlyArray<WorkspaceMemberView>,
    AuthorizationError
  >;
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

      // The emails an invitation can claim the Workspace Member with: its link emails while it has no User,
      // else the email of its User. A separate query rather than a join, which would repeat a
      // Workspace Member's row for each of its emails. The union drops an email that two sources share.
      const listInactiveWorkspaceMemberEmails = database.drizzle
        .select({
          workspaceMemberId: workspaceMemberLinksTable.workspaceMemberId,
          email: sql<string>`${workspaceMemberLinksTable.email}`.as("email"),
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
            isNull(workspaceMembersTable.userId),
            isNotNull(workspaceMemberLinksTable.email)
          )
        )
        .union(
          database.drizzle
            .select({
              workspaceMemberId: workspaceMembersTable.id,
              email: sql<string>`lower(${usersTable.email})`.as("email"),
            })
            .from(workspaceMembersTable)
            .innerJoin(
              usersTable,
              eq(usersTable.id, workspaceMembersTable.userId)
            )
            .where(
              and(
                eq(
                  workspaceMembersTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(workspaceMembersTable.status, "inactive")
              )
            )
        )
        .orderBy(sql`email`)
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
              Effect.zipWith(
                listInactiveWorkspaceMemberEmails,
                (workspaceMembers, emails) =>
                  workspaceMembers.map((workspaceMember) => {
                    if (workspaceMember.status !== "inactive") {
                      return workspaceMember;
                    }

                    return {
                      ...workspaceMember,
                      emails: emails
                        .filter(
                          (email) =>
                            email.workspaceMemberId === workspaceMember.id
                        )
                        .map(({ email }) => email),
                    };
                  })
              )
            ),
      });

      return WorkspaceMemberQueries.of({
        getSelf: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "workspace-member:read");

          return yield* getSelfWorkspaceMember().pipe(Effect.orDie);
        }).pipe(Effect.withSpan("WorkspaceMemberQueries.getSelf")),
        list: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "workspace-member:read");

          return yield* listWorkspaceMembers().pipe(Effect.orDie);
        }).pipe(Effect.withSpan("WorkspaceMemberQueries.list")),
      });
    })
  );
}
