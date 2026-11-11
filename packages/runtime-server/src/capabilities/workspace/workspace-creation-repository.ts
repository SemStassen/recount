import { Database, workspacesTable } from "@recount/db";
import { Workspace, WorkspaceSlugTakenError } from "@recount/domain/workspace";
import type { WorkspaceWriteOrder } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

interface WorkspaceCreationRepositoryShape {
  readonly insert: (
    workspace: Workspace
  ) => Effect.Effect<Workspace, WorkspaceSlugTakenError, WorkspaceWriteOrder>;
}

export class WorkspaceCreationRepository extends Context.Service<
  WorkspaceCreationRepository,
  WorkspaceCreationRepositoryShape
>()("@recount/runtime-server/workspace/WorkspaceCreationRepository") {
  static readonly layer = Layer.effect(
    WorkspaceCreationRepository,
    Effect.gen(function* () {
      const database = yield* Database;

      const insertWorkspace = SqlSchema.findOneOption({
        Request: Workspace,
        Result: Workspace,
        execute: (workspace) =>
          database.drizzle
            .insert(workspacesTable)
            .values(workspace)
            .onConflictDoNothing({ target: workspacesTable.slug })
            .returning()
            .execute(),
      });

      return WorkspaceCreationRepository.of({
        insert: Effect.fn("WorkspaceCreationRepository.insert")(
          function* (workspace) {
            return yield* insertWorkspace(workspace).pipe(
              Effect.orDie,
              Effect.flatMap(
                Effect.fromOption(
                  () => new WorkspaceSlugTakenError({ slug: workspace.slug })
                )
              )
            );
          }
        ),
      });
    })
  );
}
