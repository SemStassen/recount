import { Database, workspacesTable } from "@recount/db";
import { WorkspaceSlugTakenError } from "@recount/domain/workspace";
import type { Workspace } from "@recount/domain/workspace";
import { WorkspaceRow } from "@recount/domain/workspace/ports";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

interface WorkspaceCreationRepositoryShape {
  readonly insert: (
    workspace: Workspace
  ) => Effect.Effect<Workspace, WorkspaceSlugTakenError>;
}

export class WorkspaceCreationRepository extends Context.Service<
  WorkspaceCreationRepository,
  WorkspaceCreationRepositoryShape
>()("@recount/workspace/WorkspaceCreationRepository") {
  static readonly layer = Layer.effect(
    WorkspaceCreationRepository,
    Effect.gen(function* () {
      const database = yield* Database;

      const insertWorkspace = SqlSchema.findOneOption({
        Request: WorkspaceRow,
        Result: WorkspaceRow,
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
