import { Database, workspacesTable } from "@recount/db";
import { WorkspaceRepository } from "@recount/domain/workspace/ports";
import { WorkspaceActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceRow } from "./workspace-row.ts";

export const workspaceRepositoryPgLayer = Layer.effect(
  WorkspaceRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getActorWorkspace = SqlSchema.findOne({
      Request: Schema.Void,
      Result: WorkspaceRow,
      execute: () =>
        database.drizzle
          .select()
          .from(workspacesTable)
          .where(eq(workspacesTable.id, workspaceActor.workspaceId))
          .limit(1)
          .execute(),
    });

    const updateWorkspace = SqlSchema.findOne({
      Request: WorkspaceRow,
      Result: WorkspaceRow,
      execute: (workspace) =>
        database.drizzle
          .update(workspacesTable)
          .set(workspace)
          .where(eq(workspacesTable.id, workspaceActor.workspaceId))
          .returning()
          .execute(),
    });

    return WorkspaceRepository.of({
      // The Workspace middleware verified the actor's Workspace, so a missing row is a defect.
      getActorWorkspace: getActorWorkspace().pipe(
        Effect.orDie,
        Effect.withSpan("WorkspaceRepository.getActorWorkspace")
      ),
      update: Effect.fn("WorkspaceRepository.update")(function* (workspace) {
        return yield* updateWorkspace(workspace).pipe(Effect.orDie);
      }),
    });
  })
);
