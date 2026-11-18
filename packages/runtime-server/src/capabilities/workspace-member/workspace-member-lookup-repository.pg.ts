import {
  Database,
  usersTable,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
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
import {
  and,
  eq,
  getTableColumns,
  inArray,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const workspaceMemberLookupRepositoryPgLayer = Layer.effect(
  WorkspaceMemberLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const getWorkspaceMemberById = SqlSchema.findOneOption({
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
                sql`lower(${usersTable.email}) = ${email}`,
                and(
                  // A claimed Workspace Member keeps its links, and only its own User claims it again. So a
                  // link email finds a Workspace Member only while it has no User.
                  eq(workspaceMembersTable.status, "inactive"),
                  isNull(workspaceMembersTable.userId),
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

    const findWorkspaceMemberUserEmail = SqlSchema.findOneOption({
      Request: Schema.Struct({
        workspaceId: WorkspaceId,
        workspaceMemberId: WorkspaceMemberId,
      }),
      Result: Schema.Struct({ email: EmailAddress }),
      execute: ({ workspaceId, workspaceMemberId }) =>
        database.drizzle
          .select({ email: sql<string>`lower(${usersTable.email})` })
          .from(workspaceMembersTable)
          .innerJoin(
            usersTable,
            eq(usersTable.id, workspaceMembersTable.userId)
          )
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceId),
              eq(workspaceMembersTable.id, workspaceMemberId)
            )
          )
          .limit(1)
          .execute(),
    });

    return WorkspaceMemberLookupRepository.of({
      getById: Effect.fn("WorkspaceMemberLookupRepository.getById")(
        function* (params) {
          return yield* getWorkspaceMemberById(params).pipe(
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
      findUserEmail: Effect.fn("WorkspaceMemberLookupRepository.findUserEmail")(
        function* (params) {
          return yield* findWorkspaceMemberUserEmail(params).pipe(
            Effect.map(Option.map(({ email }) => email)),
            Effect.orDie
          );
        }
      ),
    });
  })
);
