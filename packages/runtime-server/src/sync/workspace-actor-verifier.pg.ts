import { Database, workspaceMembersTable } from "@recount/db";
import {
  WorkspaceAccessDeniedError,
  WorkspaceActor,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { WorkspaceActorVerifier } from "@recount/sync/server";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ActiveActorRow = Schema.Struct({
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  role: WorkspaceRole,
});

export const workspaceActorVerifierPgLayer = Layer.effect(
  WorkspaceActorVerifier,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const findActiveActor = SqlSchema.findOneOption({
      Request: Schema.Void,
      Result: ActiveActorRow,
      execute: () =>
        database.drizzle
          .select({
            workspaceId: workspaceMembersTable.workspaceId,
            workspaceMemberId: workspaceMembersTable.id,
            role: workspaceMembersTable.role,
          })
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId),
              eq(workspaceMembersTable.id, workspaceActor.workspaceMemberId),
              eq(workspaceMembersTable.status, "active")
            )
          )
          .limit(1)
          .execute(),
    });

    return WorkspaceActorVerifier.of({
      verifyActiveActor: Effect.gen(function* () {
        const maybeActor = yield* findActiveActor(undefined).pipe(Effect.orDie);

        if (Option.isNone(maybeActor)) {
          return yield* new WorkspaceAccessDeniedError({
            workspaceId: workspaceActor.workspaceId,
          });
        }

        return maybeActor.value;
      }).pipe(Effect.withSpan("WorkspaceActorVerifier.verifyActiveActor")),
    });
  })
);
