import { Database, workspacesTable } from "@recount/db";
import { Workspace } from "@recount/domain/workspace";
import { WorkspaceRepository } from "@recount/domain/workspace/ports";
import { WorkspaceActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const workspaceRepositoryPgLayer = Layer.effect(
  WorkspaceRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getActingWorkspace = SqlSchema.findOne({
      Request: Schema.Void,
      Result: Workspace,
      execute: () =>
        database.drizzle
          .select()
          .from(workspacesTable)
          .where(eq(workspacesTable.id, workspaceActor.workspaceId))
          .limit(1)
          .execute(),
    });

    const updateWorkspace = SqlSchema.findOne({
      Request: Workspace,
      Result: Workspace,
      execute: (workspace) =>
        database.drizzle
          .update(workspacesTable)
          .set(workspace)
          .where(eq(workspacesTable.id, workspaceActor.workspaceId))
          .returning()
          .execute(),
    });

    return WorkspaceRepository.of({
      // The Workspace middleware verified the acting Workspace, so a missing row is a defect.
      getActingWorkspace: getActingWorkspace().pipe(
        Effect.orDie,
        Effect.withSpan("WorkspaceRepository.getActingWorkspace")
      ),
      update: Effect.fn("WorkspaceRepository.update")(function* (workspace) {
        return yield* updateWorkspace(workspace).pipe(Effect.orDie);
      }),
    });
  })
);
