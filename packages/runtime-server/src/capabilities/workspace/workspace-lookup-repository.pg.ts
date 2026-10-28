import { Database, workspacesTable } from "@recount/db";
import {
  WorkspaceNotFoundError,
  WorkspaceLookupRepository,
} from "@recount/domain/workspace";
import { WorkspaceRow } from "@recount/domain/workspace/ports";
import { WorkspaceId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

export const WorkspaceLookupRepositoryPgLayer = Layer.effect(
  WorkspaceLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const getById = SqlSchema.findOneOption({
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
        return yield* getById(id).pipe(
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
