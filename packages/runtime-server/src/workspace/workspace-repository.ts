import { Database, workspaceMembersTable, workspacesTable } from "@recount/db";
import { UserId, WorkspaceId } from "@recount/kernel";
import { Workspace, WorkspaceRepository } from "@recount/workspace";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapUnexpectedError } from "../sql-errors.ts";

export const WorkspaceRepositoryLayer = Layer.effect(
  WorkspaceRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const insertWorkspace = SqlSchema.findOne({
      Request: Workspace,
      Result: Workspace,
      execute: (workspace) =>
        database.drizzle
          .insert(workspacesTable)
          .values(workspace)
          .onConflictDoNothing({ target: workspacesTable.id })
          .returning()
          .execute(),
    });

    const findWorkspaceByIdForUser = SqlSchema.findOneOption({
      Request: Schema.Struct({ workspaceId: WorkspaceId, userId: UserId }),
      Result: Workspace,
      execute: ({ workspaceId, userId }) =>
        database.drizzle
          .select({
            id: workspacesTable.id,
            name: workspacesTable.name,
            slug: workspacesTable.slug,
          })
          .from(workspacesTable)
          .innerJoin(
            workspaceMembersTable,
            eq(workspaceMembersTable.workspaceId, workspacesTable.id)
          )
          .where(
            and(
              eq(workspacesTable.id, workspaceId),
              eq(workspaceMembersTable.userId, userId)
            )
          )
          .limit(1)
          .execute(),
    });

    const listWorkspacesForUser = SqlSchema.findAll({
      Request: UserId,
      Result: Workspace,
      execute: (userId) =>
        database.drizzle
          .select({
            id: workspacesTable.id,
            name: workspacesTable.name,
            slug: workspacesTable.slug,
          })
          .from(workspacesTable)
          .innerJoin(
            workspaceMembersTable,
            eq(workspaceMembersTable.workspaceId, workspacesTable.id)
          )
          .where(eq(workspaceMembersTable.userId, userId))
          .execute(),
    });

    return WorkspaceRepository.of({
      insert: (workspace) =>
        insertWorkspace(workspace).pipe(Effect.mapError(mapUnexpectedError)),
      findByIdForUser: (params) =>
        findWorkspaceByIdForUser(params).pipe(
          Effect.mapError(mapUnexpectedError)
        ),
      listForUser: (userId) =>
        listWorkspacesForUser(userId).pipe(Effect.mapError(mapUnexpectedError)),
    });
  })
);
