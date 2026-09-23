import { Database, projectsTable } from "@recount/db";
import { ProjectId, WorkspaceActor } from "@recount/kernel";
import type { RepositoryError } from "@recount/kernel";
import { Project, ProjectNotFoundError } from "@recount/modules/project";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "#shared/sql-errors.ts";

interface ProjectQueriesShape {
  readonly get: (
    id: ProjectId
  ) => Effect.Effect<
    Project,
    ProjectNotFoundError | RepositoryError.Unexpected
  >;
  readonly list: () => Effect.Effect<
    ReadonlyArray<Project>,
    RepositoryError.Unexpected
  >;
}

export class ProjectQueries extends Context.Service<
  ProjectQueries,
  ProjectQueriesShape
>()("@recount/runtime-server/ProjectQueries") {
  static readonly layer = Layer.effect(
    ProjectQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const workspaceActor = yield* WorkspaceActor;

      const getProject = SqlSchema.findOne({
        Request: ProjectId,
        Result: Project,
        execute: (id) =>
          database.drizzle
            .select()
            .from(projectsTable)
            .where(
              and(
                eq(projectsTable.id, id),
                eq(projectsTable.workspaceId, workspaceActor.workspaceId)
              )
            )
            .limit(1)
            .execute(),
      });

      const listProjects = SqlSchema.findAll({
        Request: Schema.Void,
        Result: Project,
        execute: () =>
          database.drizzle
            .select()
            .from(projectsTable)
            .where(eq(projectsTable.workspaceId, workspaceActor.workspaceId))
            .execute(),
      });

      return ProjectQueries.of({
        get: Effect.fn("ProjectQueries.get")(function* (id) {
          return yield* getProject(id).pipe(
            mapFindOneErrors({
              onEmptyResult: () => new ProjectNotFoundError({ projectId: id }),
            })
          );
        }),
        list: Effect.fn("ProjectQueries.list")(function* () {
          return yield* listProjects().pipe(mapSqlSchemaErrors);
        }),
      });
    })
  );
}
