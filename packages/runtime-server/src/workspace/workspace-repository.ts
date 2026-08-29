import { Database, workspacesTable } from "@recount/db";
import { RepositoryError } from "@recount/kernel";
import { Workspace, WorkspaceRepository } from "@recount/workspace";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors } from "../sql-errors.ts";

export const WorkspaceRepositoryLayer = Layer.effect(
  WorkspaceRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const updateWorkspace = SqlSchema.findOne({
      Request: Workspace,
      Result: Workspace,
      execute: (workspace) =>
        database.drizzle
          .update(workspacesTable)
          .set(workspace)
          .where(eq(workspacesTable.id, workspace.id))
          .returning()
          .execute(),
    });

    return WorkspaceRepository.of({
      update: Effect.fn("WorkspaceRepository.update")(function* (workspace) {
        return yield* updateWorkspace(workspace).pipe(
          mapFindOneErrors({
            onEmptyResult: (e) => new RepositoryError.Unexpected({ cause: e }),
          })
        );
      }),
    });
  })
);
