import { Database, projectsTable, isConstraintError } from "@recount/db";
import {
  ProjectInUseError,
  ProjectNotFoundError,
} from "@recount/domain/project";
import { ProjectRepository } from "@recount/domain/project/ports";
import { ProjectId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { ProjectRow } from "./project-row.ts";

export const projectRepositoryPgLayer = Layer.effect(
  ProjectRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getProjectById = SqlSchema.findOneOption({
      Request: ProjectId,
      Result: ProjectRow,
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
          .execute(),
    });

    const insertProject = SqlSchema.findOne({
      Request: ProjectRow,
      Result: ProjectRow,
      execute: (project) =>
        database.drizzle
          .insert(projectsTable)
          .values({
            ...project,
            workspaceId: workspaceActor.workspaceId,
          })
          .returning()
          .execute(),
    });

    const updateProject = SqlSchema.findOne({
      Request: ProjectRow,
      Result: ProjectRow,
      execute: (project) =>
        database.drizzle
          .update(projectsTable)
          .set(project)
          .where(
            and(
              eq(projectsTable.id, project.id),
              eq(projectsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    const deleteProject = SqlSchema.void({
      Request: ProjectId,
      execute: (projectId) =>
        database.drizzle
          .delete(projectsTable)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .execute(),
    });

    return ProjectRepository.of({
      getById: Effect.fn("ProjectRepository.getById")(function* (id) {
        return yield* getProjectById(id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(() => new ProjectNotFoundError({ projectId: id }))
          )
        );
      }),
      insert: Effect.fn("ProjectRepository.insert")(function* (project) {
        return yield* insertProject(project).pipe(Effect.orDie);
      }),
      update: Effect.fn("ProjectRepository.update")(function* (project) {
        return yield* updateProject(project).pipe(Effect.orDie);
      }),
      delete: Effect.fn("ProjectRepository.delete")(function* (project) {
        return yield* deleteProject(project.id).pipe(
          Effect.catchIf(
            isConstraintError,
            () => Effect.fail(new ProjectInUseError({ projectId: project.id })),
            Effect.die
          )
        );
      }),
    });
  })
);
