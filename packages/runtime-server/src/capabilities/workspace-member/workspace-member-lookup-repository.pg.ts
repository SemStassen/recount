import {
  Database,
  usersTable,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import { User } from "@recount/domain/identity";
import {
  WorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import {
  EmailAddress,
  WorkspaceActor,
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
import { Effect, Layer, Schema, Struct } from "effect";
import { SqlSchema } from "effect/sql";

export const workspaceMemberLookupRepositoryPgLayer = Layer.effect(
  WorkspaceMemberLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const { workspaceId } = yield* WorkspaceActor;

    const getWorkspaceMemberById = SqlSchema.findOneOption({
      Request: WorkspaceMemberId,
      Result: WorkspaceMember,
      execute: (workspaceMemberId) =>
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
      Request: EmailAddress,
      Result: WorkspaceMember,
      execute: (email) =>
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

    const findWorkspaceMemberUser = SqlSchema.findOneOption({
      Request: WorkspaceMemberId,
      Result: Schema.Struct(
        Struct.pick(User.fields, ["id", "fullName", "email"])
      ),
      execute: (workspaceMemberId) =>
        database.drizzle
          .select({
            id: usersTable.id,
            fullName: usersTable.fullName,
            email: sql<string>`lower(${usersTable.email})`,
          })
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
        function* (id) {
          return yield* getWorkspaceMemberById(id).pipe(
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () =>
                  new WorkspaceMemberNotFoundError({
                    workspaceMemberId: id,
                  })
              )
            )
          );
        }
      ),
      listByEmail: Effect.fn("WorkspaceMemberLookupRepository.listByEmail")(
        function* (email) {
          return yield* listWorkspaceMembersByEmail(email).pipe(Effect.orDie);
        }
      ),
      findUser: Effect.fn("WorkspaceMemberLookupRepository.findUser")(
        function* (id) {
          return yield* findWorkspaceMemberUser(id).pipe(Effect.orDie);
        }
      ),
    });
  })
);
