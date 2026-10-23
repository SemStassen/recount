import { Database, projectsTable } from "@recount/db";
import {
  ProjectLookupRepository,
  Project,
  ProjectNotFoundError,
} from "@recount/domain/project";
import { ProjectId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

export const ProjectLookupRepositoryPgLayer = Layer.effect(
  ProjectLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getProjectById = SqlSchema.findOneOption({
      Request: ProjectId,
      Result: Project,
      execute: (projectId) =>
        database.drizzle
          .select()
          .from(projectsTable)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .limit(1)
          .for("update")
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
