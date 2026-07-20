import { RepositoryError, WorkspaceId } from "@recount/core";
import { Database, projectsTable } from "@recount/db";
import {
  Project,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
} from "@recount/project";
import { and, eq } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { Cause } from "effect";
import { Effect, Layer, Schema } from "effect";
import { SqlError, SqlSchema } from "effect/unstable/sql";

import { ProjectRow, ProjectRowPatch } from "./project-row";

type ProjectSqlError =
  | Cause.NoSuchElementError
  | EffectDrizzleQueryError
  | Schema.SchemaError;

const mapExistingProjectError =
  (projectId: Project["id"]) => (error: ProjectSqlError) =>
    error._tag === "NoSuchElementError"
      ? new ProjectNotFoundError({ projectId })
      : new RepositoryError({ cause: error });

const mapInsertError = (projectId: Project["id"]) => (error: ProjectSqlError) =>
  error._tag === "EffectDrizzleQueryError" &&
  SqlError.isSqlError(error.cause) &&
  error.cause.reason._tag === "UniqueViolation"
    ? new ProjectAlreadyExistsError({ projectId })
    : new RepositoryError({ cause: error });

export const layer = Layer.effect(
  ProjectRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const getProject = SqlSchema.findOne({
      Request: Schema.Struct({
        workspaceId: WorkspaceId,
        projectId: Project.fields.id,
      }),
      Result: ProjectRow,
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
          .for("update")
          .execute(),
    });

    const insertProject = SqlSchema.findOne({
      Request: Schema.Struct({ project: ProjectRow }),
      Result: ProjectRow,
      execute: ({ project }) =>
        database.drizzle
          .insert(projectsTable)
          .values(project)
          .returning()
          .execute(),
    });

    const updateProject = SqlSchema.findOne({
      Request: Schema.Struct({
        workspaceId: WorkspaceId,
        projectId: Project.fields.id,
        patch: ProjectRowPatch,
      }),
      Result: ProjectRow,
      execute: ({ workspaceId, projectId, patch }) =>
        database.drizzle
          .update(projectsTable)
          .set(patch)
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
      get: ({ workspaceId, projectId }) =>
        getProject({ workspaceId, projectId }).pipe(
          Effect.mapError(mapExistingProjectError(projectId)),
          Effect.map((project) => Project.make(project))
        ),
      insert: ({ workspaceId, project }) =>
        Effect.gen(function* () {
          if (project.workspaceId !== workspaceId) {
            return yield* Effect.fail(
              new RepositoryError({
                cause: "Project does not belong to the current Workspace",
              })
            );
          }
          return yield* insertProject({ project }).pipe(
            Effect.mapError(mapInsertError(project.id)),
            Effect.map((result) => Project.make(result))
          );
        }),
      update: ({ workspaceId, projectId, patch }) =>
        updateProject({ workspaceId, projectId, patch }).pipe(
          Effect.mapError(mapExistingProjectError(projectId)),
          Effect.map((project) => Project.make(project))
        ),
    });
  })
);
