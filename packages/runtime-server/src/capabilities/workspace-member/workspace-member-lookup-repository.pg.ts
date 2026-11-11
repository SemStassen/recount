import {
  Database,
  usersTable,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  ActiveWorkspaceMember,
  WorkspaceMember,
  WorkspaceMemberLookupRepository,
} from "@recount/domain/workspace-member";
import {
  EmailAddress,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, eq, getTableColumns, inArray, or, sql } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const workspaceMemberLookupRepositoryPgLayer = Layer.effect(
  WorkspaceMemberLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const listWorkspaceMembersByEmail = SqlSchema.findAll({
      Request: Schema.Struct({ workspaceId: WorkspaceId, email: EmailAddress }),
      Result: WorkspaceMember,
      execute: ({ workspaceId, email }) =>
        database.drizzle
          .select(getTableColumns(workspaceMembersTable))
          .from(workspaceMembersTable)
          .leftJoin(usersTable, eq(usersTable.id, workspaceMembersTable.userId))
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceId),
              or(
                and(
                  eq(workspaceMembersTable.status, "active"),
                  sql`lower(${usersTable.email}) = ${email}`
                ),
                and(
                  // A claimed Member keeps its links, so without the status check an old link
                  // email would still find it after its User changed email.
                  eq(workspaceMembersTable.status, "imported"),
                  inArray(
                    workspaceMembersTable.id,
                    database.drizzle
                      .select({
                        id: workspaceMemberLinksTable.workspaceMemberId,
                      })
                      .from(workspaceMemberLinksTable)
                      .where(
                        and(
                          eq(
                            workspaceMemberLinksTable.workspaceId,
                            workspaceId
                          ),
                          eq(workspaceMemberLinksTable.email, email)
                        )
                      )
                  )
                )
              )
            )
          )
          .orderBy(workspaceMembersTable.id)
          .execute(),
    });

    const findWorkspaceMemberByUser = SqlSchema.findOneOption({
      Request: Schema.Struct({ workspaceId: WorkspaceId, userId: UserId }),
      Result: ActiveWorkspaceMember,
      execute: ({ workspaceId, userId }) =>
        database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceId),
              eq(workspaceMembersTable.userId, userId)
            )
          )
          .limit(1)
          .execute(),
    });

    const getWorkspaceMemberForUpdate = SqlSchema.findOne({
      Request: Schema.Struct({
        workspaceId: WorkspaceId,
        workspaceMemberId: WorkspaceMemberId,
      }),
      Result: WorkspaceMember,
      execute: ({ workspaceId, workspaceMemberId }) =>
        database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceId),
              eq(workspaceMembersTable.id, workspaceMemberId)
            )
          )
          .for("update")
          .execute(),
    });

    return WorkspaceMemberLookupRepository.of({
      listByEmail: Effect.fn("WorkspaceMemberLookupRepository.listByEmail")(
        function* (params) {
          return yield* listWorkspaceMembersByEmail(params).pipe(Effect.orDie);
        }
      ),
      findByUser: Effect.fn("WorkspaceMemberLookupRepository.findByUser")(
        function* (params) {
          return yield* findWorkspaceMemberByUser(params).pipe(Effect.orDie);
        }
      ),
      // An invitation references the Member with a foreign key, so a missing row is a defect.
      getById: Effect.fn("WorkspaceMemberLookupRepository.getById")(
        function* (params) {
          return yield* getWorkspaceMemberForUpdate(params).pipe(Effect.orDie);
        }
      ),
    });
  })
);
