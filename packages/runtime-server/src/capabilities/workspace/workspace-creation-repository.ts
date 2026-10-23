import { Database, workspacesTable } from "@recount/db";
import { Workspace, WorkspaceSlugTakenError } from "@recount/domain/workspace";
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

      const insertWorkspace = SqlSchema.findOne({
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
              Effect.catchTags({
                EffectDrizzleQueryError: Effect.die,
                SchemaError: Effect.die,
                // Another Workspace already holds the slug, so nothing was inserted.
                NoSuchElementError: () =>
                  Effect.fail(
                    new WorkspaceSlugTakenError({ slug: workspace.slug })
                  ),
              })
            );
          }
        ),
      });
    })
  );
}
