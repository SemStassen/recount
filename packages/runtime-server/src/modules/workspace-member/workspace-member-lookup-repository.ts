import { Database, usersTable, workspaceMembersTable } from "@recount/db";
import { EmailAddress, UserId, WorkspaceId } from "@recount/kernel";
import {
  WorkspaceMember,
  WorkspaceMemberLookupRepository,
} from "@recount/modules/workspace-member";
import { and, eq, sql } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapSqlSchemaErrors } from "#shared/sql-errors.ts";

export const WorkspaceMemberLookupRepositoryLayer = Layer.effect(
  WorkspaceMemberLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const findByEmail = SqlSchema.findOneOption({
      Request: Schema.Struct({ workspaceId: WorkspaceId, email: EmailAddress }),
      Result: WorkspaceMember,
      execute: ({ workspaceId, email }) =>
        database.drizzle
          .select({
            id: workspaceMembersTable.id,
            userId: workspaceMembersTable.userId,
            role: workspaceMembersTable.role,
            username: workspaceMembersTable.username,
          })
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

    const findByUser = SqlSchema.findOneOption({
      Request: Schema.Struct({ workspaceId: WorkspaceId, userId: UserId }),
      Result: WorkspaceMember,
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

    return WorkspaceMemberLookupRepository.of({
      findByEmail: Effect.fn("WorkspaceMemberLookupRepository.findByEmail")(
        function* (params) {
          return yield* findByEmail(params).pipe(mapSqlSchemaErrors);
        }
      ),
      findByUser: Effect.fn("WorkspaceMemberLookupRepository.findByUser")(
        function* (params) {
          return yield* findByUser(params).pipe(mapSqlSchemaErrors);
        }
      ),
    });
  })
);
