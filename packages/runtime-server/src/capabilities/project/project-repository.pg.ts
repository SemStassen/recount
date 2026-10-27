import { Database, projectsTable, timeEntriesTable } from "@recount/db";
import {
  ProjectInUseError,
  ProjectNotFoundError,
} from "@recount/domain/project";
import { ProjectRepository, ProjectRow } from "@recount/domain/project/ports";
import { ProjectId, WorkspaceActor } from "@recount/kernel";
import { and, eq, notExists } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const ProjectRepositoryPgLayer = Layer.effect(
  ProjectRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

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

    const updateProject = SqlSchema.findOneOption({
      Request: Schema.Struct({
        projectId: ProjectId,
        values: Schema.Struct({
          clientId: ProjectRow.fields.clientId,
          name: ProjectRow.fields.name,
          isBillable: ProjectRow.fields.isBillable,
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

    const deleteUnusedProject = SqlSchema.findOneOption({
      Request: ProjectId,
      Result: ProjectRow,
      execute: (projectId) =>
        database.drizzle
          .delete(projectsTable)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, workspaceActor.workspaceId),
              notExists(
                database.drizzle
                  .select({ id: timeEntriesTable.id })
                  .from(timeEntriesTable)
                  .where(
                    and(
                      eq(timeEntriesTable.projectId, projectsTable.id),
                      eq(
                        timeEntriesTable.workspaceId,
                        projectsTable.workspaceId
                      )
                    )
                  )
              )
            )
          )
          .returning()
          .execute(),
    });

    const findProjectId = SqlSchema.findOneOption({
      Request: ProjectId,
      Result: Schema.Struct({ id: ProjectId }),
      execute: (projectId) =>
        database.drizzle
          .select({ id: projectsTable.id })
          .from(projectsTable)
          .where(
            and(
              eq(projectsTable.id, projectId),
              eq(projectsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .execute(),
    });

    return ProjectRepository.of({
      insert: Effect.fn("ProjectRepository.insert")(function* (project) {
        return yield* insertProject(project).pipe(Effect.orDie);
      }),
      update: Effect.fn("ProjectRepository.update")(function* (project) {
        return yield* updateProject({
          projectId: project.id,
          values: project,
        }).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new ProjectNotFoundError({ projectId: project.id })
            )
          )
        );
      }),
      delete: Effect.fn("ProjectRepository.delete")(function* (project) {
        const deleted = yield* deleteUnusedProject(project.id).pipe(
          Effect.orDie
        );

        if (Option.isSome(deleted)) {
          return yield* Effect.void;
        }

        const remaining = yield* findProjectId(project.id).pipe(Effect.orDie);

        return yield* Option.isSome(remaining)
          ? new ProjectInUseError({ projectId: project.id })
          : new ProjectNotFoundError({ projectId: project.id });
      }),
    });
  })
);
