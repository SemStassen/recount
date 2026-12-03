import { Database, workspacesTable } from "@recount/db";
import { WorkspaceNotFoundError } from "@recount/domain/workspace";
import { WorkspaceLookupRepository } from "@recount/domain/workspace/operations";
import { WorkspaceId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceRow } from "./workspace-row.ts";

export const workspaceLookupRepositoryPgLayer = Layer.effect(
  WorkspaceLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const getWorkspaceById = SqlSchema.findOneOption({
      Request: WorkspaceId,
      Result: WorkspaceRow,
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
        return yield* getWorkspaceById(id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new WorkspaceNotFoundError({ workspaceId: id })
            )
          )
        );
      }),
    });
  })
);
