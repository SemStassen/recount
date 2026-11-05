import { Database, projectsTable } from "@recount/db";
import {
  ProjectLookupRepository,
  ProjectNotFoundError,
} from "@recount/domain/project";
import { ProjectRow } from "@recount/domain/project/ports";
import { ProjectId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

export const projectLookupRepositoryPgLayer = Layer.effect(
  ProjectLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const getProjectById = SqlSchema.findOneOption({
      Request: ProjectId,
      Result: ProjectRow,
      execute: (projectId) =>
        database.drizzle
          .select()
          .from(projectsTable)
          .where(eq(projectsTable.id, projectId))
          .limit(1)
          .execute(),
    });

    return ProjectLookupRepository.of({
      getById: Effect.fn("ProjectLookupRepository.getById")(function* (id) {
        return yield* getProjectById(id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(() => new ProjectNotFoundError({ projectId: id }))
          )
        );
      }),
    });
  })
);
