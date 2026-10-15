import { Database, workspacesTable } from "@recount/db";
import {
  Workspace,
  WorkspaceNotFoundError,
  WorkspaceLookupRepository,
} from "@recount/domain/workspace";
import { WorkspaceId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

export const WorkspaceLookupRepositoryPgLayer = Layer.effect(
  WorkspaceLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const getById = SqlSchema.findOne({
      Request: WorkspaceId,
      Result: Workspace,
      execute: (id) =>
        database.drizzle
          .select()
          .from(workspacesTable)
          .where(eq(workspacesTable.id, id))
          .limit(1)
          .execute(),
    });

    return WorkspaceLookupRepository.of({
      getById: Effect.fn("WorkspaceLookupRepository.getById")(function* (id) {
        return yield* getById(id).pipe(
          mapFindOneErrors({
            onEmptyResult: () =>
              new WorkspaceNotFoundError({ workspaceId: id }),
          })
        );
      }),
    });
  })
);
