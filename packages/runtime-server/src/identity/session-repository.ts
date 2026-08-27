import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { SessionRepository } from "@recount/identity";
import { SessionId, UserId, WorkspaceId } from "@recount/kernel";
import { and, eq, exists } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapSqlSchemaErrors } from "../sql-errors.ts";

export const SessionRepositoryLayer = Layer.effect(
  SessionRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const setLastActiveWorkspace = SqlSchema.void({
      Request: Schema.Struct({
        id: SessionId,
        userId: UserId,
        workspaceId: WorkspaceId,
      }),
      execute: ({ id, userId, workspaceId }) =>
        database.drizzle
          .update(sessionsTable)
          .set({ lastActiveWorkspaceId: workspaceId })
          .where(
            and(
              eq(sessionsTable.id, id),
              eq(sessionsTable.userId, userId),
              exists(
                database.drizzle
                  .select({ id: workspaceMembersTable.id })
                  .from(workspaceMembersTable)
                  .where(
                    and(
                      eq(workspaceMembersTable.userId, userId),
                      eq(workspaceMembersTable.workspaceId, workspaceId)
                    )
                  )
              )
            )
          )
          .returning({ id: sessionsTable.id })
          .execute(),
    });

    return SessionRepository.of({
      setLastActiveWorkspace: Effect.fn(
        "SessionRepository.setLastActiveWorkspace"
      )(function* (params) {
        return yield* setLastActiveWorkspace(params).pipe(mapSqlSchemaErrors);
      }),
    });
  })
);
