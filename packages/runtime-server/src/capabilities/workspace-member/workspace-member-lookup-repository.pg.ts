import {
  Database,
  usersTable,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  ActiveWorkspaceMember,
  ImportedWorkspaceMember,
  WorkspaceMemberLookupRepository,
} from "@recount/domain/workspace-member";
import { EmailAddress, WorkspaceId } from "@recount/kernel";
import { and, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const workspaceMemberLookupRepositoryPgLayer = Layer.effect(
  WorkspaceMemberLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const findActiveWorkspaceMemberByEmail = SqlSchema.findOneOption({
      Request: Schema.Struct({ workspaceId: WorkspaceId, email: EmailAddress }),
      Result: ActiveWorkspaceMember,
      execute: ({ workspaceId, email }) =>
        database.drizzle
          .select(getTableColumns(workspaceMembersTable))
          .from(workspaceMembersTable)
          .innerJoin(
            usersTable,
            eq(usersTable.id, workspaceMembersTable.userId)
          )
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceId),
              sql`lower(${usersTable.email}) = ${email}`
            )
          )
          .limit(1)
          .execute(),
    });

    const findImportedWorkspaceMemberByEmail = SqlSchema.findOneOption({
      Request: Schema.Struct({ workspaceId: WorkspaceId, email: EmailAddress }),
      Result: ImportedWorkspaceMember,
      execute: ({ workspaceId, email }) =>
        database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceId),
              // A claimed Member keeps its links, so without the status check an old link
              // email would still find it after its User changed email.
              eq(workspaceMembersTable.status, "imported"),
              inArray(
                workspaceMembersTable.id,
                database.drizzle
                  .select({ id: workspaceMemberLinksTable.workspaceMemberId })
                  .from(workspaceMemberLinksTable)
                  .where(
                    and(
                      eq(workspaceMemberLinksTable.workspaceId, workspaceId),
                      eq(workspaceMemberLinksTable.email, email)
                    )
                  )
              )
            )
          )
          .limit(1)
          .execute(),
    });

    return WorkspaceMemberLookupRepository.of({
      findActiveByEmail: Effect.fn(
        "WorkspaceMemberLookupRepository.findActiveByEmail"
      )(function* (params) {
        return yield* findActiveWorkspaceMemberByEmail(params).pipe(
          Effect.orDie
        );
      }),
      findImportedByEmail: Effect.fn(
        "WorkspaceMemberLookupRepository.findImportedByEmail"
      )(function* (params) {
        return yield* findImportedWorkspaceMemberByEmail(params).pipe(
          Effect.orDie
        );
      }),
    });
  })
);
