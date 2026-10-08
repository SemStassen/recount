import { Database, projectsTable, projectIntegrationsTable } from "@recount/db";
import { ProjectId, WorkspaceActor } from "@recount/kernel";
import type { RepositoryError } from "@recount/kernel";
import { ProjectIntegration } from "@recount/modules/integrations";
import { Project, ProjectNotFoundError } from "@recount/modules/project";
import { and, eq, getTableColumns } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "#shared/sql-errors.ts";

const ProjectView = Schema.Struct({
  ...Project.fields,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: ProjectIntegration.fields.provider,
    })
  ),
});

type ProjectView = typeof ProjectView.Type;

interface ProjectQueriesShape {
  readonly get: (
    id: ProjectId
  ) => Effect.Effect<
    ProjectView,
    ProjectNotFoundError | RepositoryError.Unexpected
  >;
  readonly list: () => Effect.Effect<
    ReadonlyArray<ProjectView>,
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
        Result: ProjectView,
        execute: (id) =>
          database.drizzle
            .select({
              ...getTableColumns(projectsTable),
              externalProject: {
                provider: projectIntegrationsTable.provider,
              },
            })
            .from(projectsTable)
            .leftJoin(
              projectIntegrationsTable,
              and(
                eq(projectIntegrationsTable.projectId, projectsTable.id),
                eq(
                  projectIntegrationsTable.workspaceId,
                  projectsTable.workspaceId
                )
              )
            )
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
        Result: ProjectView,
        execute: () =>
          database.drizzle
            .select({
              ...getTableColumns(projectsTable),
              externalProject: {
                provider: projectIntegrationsTable.provider,
              },
            })
            .from(projectsTable)
            .leftJoin(
              projectIntegrationsTable,
              and(
                eq(projectIntegrationsTable.projectId, projectsTable.id),
                eq(
                  projectIntegrationsTable.workspaceId,
                  projectsTable.workspaceId
                )
              )
            )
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
