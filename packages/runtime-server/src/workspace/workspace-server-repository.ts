import { Database, workspacesTable } from "@recount/db";
import { RepositoryError } from "@recount/kernel";
import { Workspace } from "@recount/workspace";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors } from "../sql-errors.ts";

interface WorkspaceServerRepositoryShape {
  readonly insert: (
    workspace: Workspace
  ) => Effect.Effect<Workspace, RepositoryError.Unexpected>;
}

export class WorkspaceServerRepository extends Context.Service<
  WorkspaceServerRepository,
  WorkspaceServerRepositoryShape
>()("@recount/runtime-server/WorkspaceServerRepository") {}

export const WorkspaceServerRepositoryLayer = Layer.effect(
  WorkspaceServerRepository,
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

    return WorkspaceServerRepository.of({
      insert: Effect.fn("WorkspaceRepository.insert")(function* (workspace) {
        return yield* insertWorkspace(workspace).pipe(
          mapFindOneErrors({
            onEmptyResult: (e) => new RepositoryError.Unexpected({ cause: e }),
          })
        );
      }),
    });
  })
);
