import { Database, projectsTable } from "@recount/db";
import { ProjectId, RepositoryError } from "@recount/kernel";
import {
  Project,
  ProjectNotFoundError,
  ProjectRepository,
} from "@recount/project";
import { WorkspaceContext } from "@recount/protocol";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "../sql-errors.ts";

export const ProjectRepositoryLayer = Layer.effect(
  ProjectRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceContext = yield* WorkspaceContext;

    const findProjectById = SqlSchema.findOneOption({
      Request: ProjectId,
      Result: Project,
      execute: (projectId) =>
        database.drizzle
          .select()
          .from(projectsTable)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, workspaceContext.workspace.id)
            )
          )
          .limit(1)
          .for("update")
          .execute(),
    });

    const insertProject = SqlSchema.findOne({
      Request: Project,
      Result: Project,
      execute: (project) =>
        database.drizzle
          .insert(projectsTable)
          .values({
            ...project,
            workspaceId: workspaceContext.workspace.id,
          })
          .onConflictDoNothing({ target: projectsTable.id })
          .returning()
          .execute(),
    });

    const updateProject = SqlSchema.findOne({
      Request: Schema.Struct({
        projectId: ProjectId,
        values: Schema.Struct({
          name: Project.fields.name,
          isBillable: Project.fields.isBillable,
        }),
      }),
      Result: Project,
      execute: ({ projectId, values }) =>
        database.drizzle
          .update(projectsTable)
          .set(values)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, workspaceContext.workspace.id)
            )
          )
          .returning()
          .execute(),
    });

    return ProjectRepository.of({
      findById: Effect.fn("ProjectRepository.findById")(function* (projectId) {
        return yield* findProjectById(projectId).pipe(mapSqlSchemaErrors);
      }),
      insert: Effect.fn("ProjectRepository.insert")(function* (project) {
        return yield* insertProject(project).pipe(
          mapFindOneErrors({
            onEmptyResult: (e) =>
              new RepositoryError.Unexpected({
                cause: e,
              }),
          })
        );
      }),
      update: Effect.fn("ProjectRepository.update")(function* (project) {
        return yield* updateProject({
          projectId: project.id,
          values: {
            name: project.name,
            isBillable: project.isBillable,
          },
        }).pipe(
          mapFindOneErrors({
            onEmptyResult: () =>
              new ProjectNotFoundError({ projectId: project.id }),
          })
        );
      }),
    });
  })
);
