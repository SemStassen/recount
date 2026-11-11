import {
  Database,
  usersTable,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  WorkspaceMember,
  WorkspaceMemberLookupRepository,
} from "@recount/domain/workspace-member";
import { EmailAddress, WorkspaceId } from "@recount/kernel";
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
          .for("update", { of: workspaceMembersTable })
          .execute(),
    });

    return WorkspaceMemberLookupRepository.of({
      listByEmail: Effect.fn("WorkspaceMemberLookupRepository.listByEmail")(
        function* (params) {
          return yield* listWorkspaceMembersByEmail(params).pipe(Effect.orDie);
        }
      ),
    });
  })
);
