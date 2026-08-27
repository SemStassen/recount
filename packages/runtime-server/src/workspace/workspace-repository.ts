import { Database, workspacesTable } from "@recount/db";
import { RepositoryError } from "@recount/kernel";
import { Workspace, WorkspaceRepository } from "@recount/workspace";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors } from "../sql-errors.ts";

export const WorkspaceRepositoryLayer = Layer.effect(
  WorkspaceRepository,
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

    return WorkspaceRepository.of({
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
