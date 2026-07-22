import { ProjectId, RepositoryError, WorkspaceId } from "@recount/core";
import { Database, projectsTable } from "@recount/db";
import {
  Project,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
  ProjectUpdate,
} from "@recount/project";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneError } from "../sql-errors";

export const ProjectRepositoryLayer = Layer.effect(
  ProjectRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const getProject = SqlSchema.findOne({
      Request: Schema.Struct({
        workspaceId: WorkspaceId,
        projectId: ProjectId,
      }),
      Result: Project,
      execute: ({ workspaceId, projectId }) =>
        database.drizzle
          .select()
          .from(projectsTable)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, workspaceId)
            )
          )
          .limit(1)
          .execute(),
    });

    const insertProject = SqlSchema.findOne({
      Request: Schema.Struct({ project: Project }),
      Result: Project,
      execute: ({ project }) =>
        database.drizzle
          .insert(projectsTable)
          .values(project)
          .onConflictDoNothing({ target: projectsTable.id })
          .returning()
          .execute(),
    });

    const updateProject = SqlSchema.findOne({
      Request: Schema.Struct({
        workspaceId: WorkspaceId,
        projectId: ProjectId,
        values: ProjectUpdate,
      }),
      Result: Project,
      execute: ({ workspaceId, projectId, values }) =>
        database.drizzle
          .update(projectsTable)
          .set(values)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    return ProjectRepository.of({
      get: ({ scope, projectId }) =>
        getProject({ workspaceId: scope.workspaceId, projectId }).pipe(
          Effect.mapError(
            mapFindOneError(() => new ProjectNotFoundError({ projectId }))
          )
        ),
      insert: ({ scope, project }) =>
        Effect.gen(function* () {
          if (project.workspaceId !== scope.workspaceId) {
            return yield* Effect.fail(
              new RepositoryError({
                cause: "Project does not belong to the current Workspace",
              })
            );
          }

          return yield* insertProject({ project }).pipe(
            Effect.mapError(
              mapFindOneError(
                () => new ProjectAlreadyExistsError({ projectId: project.id })
              )
            )
          );
        }),
      update: ({ scope, projectId, patch }) =>
        updateProject({
          workspaceId: scope.workspaceId,
          projectId,
          values: patch,
        }).pipe(
          Effect.mapError(
            mapFindOneError(() => new ProjectNotFoundError({ projectId }))
          )
        ),
    });
  })
);
