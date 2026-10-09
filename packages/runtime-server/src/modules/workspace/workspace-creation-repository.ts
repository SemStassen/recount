import { Database, workspacesTable } from "@recount/db";
import { RepositoryError } from "@recount/kernel";
import { Workspace } from "@recount/modules/workspace";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

interface WorkspaceCreationRepositoryShape {
  readonly insert: (
    workspace: Workspace
  ) => Effect.Effect<Workspace, RepositoryError.Unexpected>;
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
            .onConflictDoNothing({ target: workspacesTable.id })
            .returning()
            .execute(),
      });

      return WorkspaceCreationRepository.of({
        insert: Effect.fn("WorkspaceCreationRepository.insert")(
          function* (workspace) {
            return yield* insertWorkspace(workspace).pipe(
              mapFindOneErrors({
                onEmptyResult: (e) =>
                  new RepositoryError.Unexpected({ cause: e }),
              })
            );
          }
        ),
      });
    })
  );
}
