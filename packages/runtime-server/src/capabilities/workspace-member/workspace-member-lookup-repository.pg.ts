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

    const findByEmail = SqlSchema.findOneOption({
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
                sql`lower(${usersTable.email}) = ${email}`,
                // A claimed Member keeps its links, so without the status check an old link
                // email would still find it after its User changed email.
                and(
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
          .limit(1)
          .execute(),
    });

    return WorkspaceMemberLookupRepository.of({
      findByEmail: Effect.fn("WorkspaceMemberLookupRepository.findByEmail")(
        function* (params) {
          return yield* findByEmail(params).pipe(Effect.orDie);
        }
      ),
    });
  })
);
