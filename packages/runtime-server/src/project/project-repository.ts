import { Database, projectsTable } from "@recount/db";
import { ProjectId, RepositoryError } from "@recount/kernel";
import {
  Project,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
  ProjectScope,
  ProjectUpdate,
} from "@recount/project";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneError, mapUnexpectedError } from "../sql-errors.ts";

export const ProjectRepositoryLayer = Layer.effect(
  ProjectRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const findProjectById = SqlSchema.findOneOption({
      Request: Schema.Struct({
        scope: ProjectScope,
        projectId: ProjectId,
      }),
      Result: Project,
      execute: ({ scope, projectId }) =>
        database.drizzle
          .select()
          .from(projectsTable)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, scope.workspaceId)
            )
          )
          .limit(1)
          .for("update")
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
        scope: ProjectScope,
        projectId: ProjectId,
        values: ProjectUpdate,
      }),
      Result: Project,
      execute: ({ scope, projectId, values }) =>
        database.drizzle
          .update(projectsTable)
          .set(values)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, scope.workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    return ProjectRepository.of({
      findById: ({ scope, projectId }) =>
        findProjectById({ scope, projectId }).pipe(
          Effect.mapError(mapUnexpectedError)
        ),
      insert: ({ scope, project }) =>
        Effect.gen(function* () {
          if (project.workspaceId !== scope.workspaceId) {
            return yield* Effect.fail(
              new RepositoryError.Unexpected({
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
      update: ({ scope, project }) =>
        updateProject({
          scope,
          projectId: project.id,
          values: {
            name: project.name,
            isBillable: project.isBillable,
          },
        }).pipe(
          Effect.mapError(
            mapFindOneError(
              () => new ProjectNotFoundError({ projectId: project.id })
            )
          )
        ),
    });
  })
);
