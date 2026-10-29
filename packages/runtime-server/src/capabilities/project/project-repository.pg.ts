import { Database, projectsTable, isConstraintError } from "@recount/db";
import {
  ProjectInUseError,
  ProjectNotFoundError,
} from "@recount/domain/project";
import { ProjectRepository, ProjectRow } from "@recount/domain/project/ports";
import { ProjectId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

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
          .for("no key update")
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
          .onConflictDoNothing({ target: projectsTable.id })
          .returning()
          .execute(),
    });

    const updateProject = SqlSchema.findOne({
      Request: Schema.Struct({
        projectId: ProjectId,
        values: Schema.Struct({
          clientId: ProjectRow.fields.clientId,
          name: ProjectRow.fields.name,
          isBillable: ProjectRow.fields.isBillable,
          hourlyRate: ProjectRow.fields.hourlyRate,
          color: ProjectRow.fields.color,
          summary: ProjectRow.fields.summary,
          archivedAt: ProjectRow.fields.archivedAt,
        }),
      }),
      Result: ProjectRow,
      execute: ({ projectId, values }) =>
        database.drizzle
          .update(projectsTable)
          .set(values)
          .where(
            and(
              eq(projectsTable.id, projectId),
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
        return yield* updateProject({
          projectId: project.id,
          values: project,
        }).pipe(Effect.orDie);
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
