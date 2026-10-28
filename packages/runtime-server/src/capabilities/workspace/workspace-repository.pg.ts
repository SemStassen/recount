import { Database, workspacesTable } from "@recount/db";
import { WorkspaceNotFoundError } from "@recount/domain/workspace";
import {
  WorkspaceRepository,
  WorkspaceRow,
} from "@recount/domain/workspace/ports";
import { WorkspaceActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const WorkspaceRepositoryPgLayer = Layer.effect(
  WorkspaceRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const actor = yield* WorkspaceActor;

    const getWorkspace = SqlSchema.findOneOption({
      Request: Schema.Void,
      Result: WorkspaceRow,
      execute: () =>
        database.drizzle
          .select()
          .from(workspacesTable)
          .where(eq(workspacesTable.id, actor.workspaceId))
          .limit(1)
          .for("update")
          .execute(),
    });

    const updateWorkspace = SqlSchema.findOneOption({
      Request: Schema.Struct({
        values: Schema.Struct({
          name: WorkspaceRow.fields.name,
          currency: WorkspaceRow.fields.currency,
          hourlyRate: WorkspaceRow.fields.hourlyRate,
        }),
      }),
      Result: WorkspaceRow,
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
        Effect.orDie,
        Effect.flatMap(
          Effect.fromOption(
            () => new WorkspaceNotFoundError({ workspaceId: actor.workspaceId })
          )
        )
      ),
      update: Effect.fn("WorkspaceRepository.update")(function* (workspace) {
        return yield* updateWorkspace({
          values: workspace,
        }).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () =>
                new WorkspaceNotFoundError({ workspaceId: actor.workspaceId })
            )
          )
        );
      }),
    });
  })
);
