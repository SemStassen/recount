import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { SessionId, UserId, WorkspaceId } from "@recount/kernel";
import { and, eq, exists } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface SessionRepositoryShape {
  readonly updateLastActiveWorkspace: (params: {
    id: SessionId;
    userId: UserId;
    workspaceId: WorkspaceId;
  }) => Effect.Effect<void>;
}

export class SessionRepository extends Context.Service<
  SessionRepository,
  SessionRepositoryShape
>()("@recount/runtime-server/identity/SessionRepository") {
  static readonly layer = Layer.effect(
    SessionRepository,
    Effect.gen(function* () {
      const database = yield* Database;

      const updateLastActiveWorkspace = SqlSchema.void({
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
                        eq(workspaceMembersTable.workspaceId, workspaceId),
                        eq(workspaceMembersTable.status, "active")
                      )
                    )
                )
              )
            )
            .execute(),
      });

      return SessionRepository.of({
        updateLastActiveWorkspace: Effect.fn(
          "SessionRepository.updateLastActiveWorkspace"
        )(function* (params) {
          return yield* updateLastActiveWorkspace(params).pipe(Effect.orDie);
        }),
      });
    })
  );
}
