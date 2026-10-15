import { Database, workspacesTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { Workspace, WorkspaceNotFoundError } from "@recount/modules/workspace";
import { WorkspaceRepository } from "@recount/modules/workspace/composition";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

export const WorkspaceRepositoryLayer = Layer.effect(
  WorkspaceRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const actor = yield* WorkspaceActor;

    const getWorkspace = SqlSchema.findOne({
      Request: Schema.Void,
      Result: Workspace,
      execute: () =>
        database.drizzle
          .select()
          .from(workspacesTable)
          .where(eq(workspacesTable.id, actor.workspaceId))
          .limit(1)
          .for("update")
          .execute(),
    });

    const updateWorkspace = SqlSchema.findOne({
      Request: Schema.Struct({
        values: Schema.Struct({
          name: Workspace.fields.name,
        }),
      }),
      Result: Workspace,
      execute: ({ values }) =>
        database.drizzle
          .update(workspacesTable)
          .set(values)
          .where(eq(workspacesTable.id, actor.workspaceId))
          .returning()
          .execute(),
    });

    return WorkspaceRepository.of({
      getByWorkspaceId: getWorkspace().pipe(
        mapFindOneErrors({
          onEmptyResult: () =>
            new WorkspaceNotFoundError({ workspaceId: actor.workspaceId }),
        })
      ),
      update: Effect.fn("WorkspaceRepository.update")(function* (workspace) {
        return yield* updateWorkspace({
          values: workspace,
        }).pipe(
          mapFindOneErrors({
            onEmptyResult: () =>
              new WorkspaceNotFoundError({ workspaceId: actor.workspaceId }),
          })
        );
      }),
    });
  })
);
