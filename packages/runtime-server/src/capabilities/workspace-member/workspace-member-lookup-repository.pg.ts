import { Database, usersTable, workspaceMembersTable } from "@recount/db";
import {
  WorkspaceMember,
  WorkspaceMemberLookupRepository,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import {
  EmailAddress,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, eq, sql } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const workspaceMemberLookupRepositoryPgLayer = Layer.effect(
  WorkspaceMemberLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const findById = SqlSchema.findOneOption({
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
          .limit(1)
          .execute(),
    });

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
            avatarFileId: workspaceMembersTable.avatarFileId,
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
      getById: Effect.fn("WorkspaceMemberLookupRepository.getById")(
        function* (params) {
          return yield* findById(params).pipe(
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () =>
                  new WorkspaceMemberNotFoundError({
                    workspaceMemberId: params.workspaceMemberId,
                  })
              )
            )
          );
        }
      ),
      findByEmail: Effect.fn("WorkspaceMemberLookupRepository.findByEmail")(
        function* (params) {
          return yield* findByEmail(params).pipe(Effect.orDie);
        }
      ),
      findByUser: Effect.fn("WorkspaceMemberLookupRepository.findByUser")(
        function* (params) {
          return yield* findByUser(params).pipe(Effect.orDie);
        }
      ),
    });
  })
);
