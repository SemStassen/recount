import { Database, workspacesTable } from "@recount/db";
import { Workspace, WorkspaceRepository } from "@recount/workspace";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapUnexpectedError } from "../sql-errors.ts";

export const WorkspaceRepositoryLayer = Layer.effect(
  WorkspaceRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const insertWorkspace = SqlSchema.findOne({
      Request: Schema.Struct({ workspace: Workspace }),
      Result: Workspace,
      execute: ({ workspace }) =>
        database.drizzle
          .insert(workspacesTable)
          .values(workspace)
          .onConflictDoNothing({ target: workspacesTable.id })
          .returning()
          .execute(),
    });

    return WorkspaceRepository.of({
      insert: (workspace) =>
        insertWorkspace({ workspace }).pipe(
          Effect.mapError(mapUnexpectedError)
        ),
    });
  })
);
