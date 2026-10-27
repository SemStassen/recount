import {
  clientsTable,
  Database,
  projectsTable,
  projectIntegrationsTable,
} from "@recount/db";
import { ProjectIntegration } from "@recount/domain/integrations";
import { ProjectNotFoundError } from "@recount/domain/project";
import { ProjectRow } from "@recount/domain/project/ports";
import { ProjectId, WorkspaceActor } from "@recount/kernel";
import { and, eq, getTableColumns, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ProjectView = Schema.Struct({
  ...ProjectRow.fields,
  /** True when the Project or its Client is archived. */
  isArchived: Schema.Boolean,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: ProjectIntegration.fields.provider,
    })
  ),
});

type ProjectView = typeof ProjectView.Type;

interface ProjectQueriesShape {
  readonly getById: (
    id: ProjectId
  ) => Effect.Effect<ProjectView, ProjectNotFoundError>;
  readonly list: Effect.Effect<ReadonlyArray<ProjectView>>;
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

      const selectProjectViews = () =>
        database.drizzle
          .select({
            ...getTableColumns(projectsTable),
            isArchived: sql<boolean>`${projectsTable.archivedAt} is not null or ${clientsTable.archivedAt} is not null`,
            externalProject: {
              provider: projectIntegrationsTable.provider,
            },
          })
          .from(projectsTable)
          .leftJoin(
            clientsTable,
            and(
              eq(clientsTable.id, projectsTable.clientId),
              eq(clientsTable.workspaceId, projectsTable.workspaceId)
            )
          )
          .leftJoin(
            projectIntegrationsTable,
            and(
              eq(projectIntegrationsTable.projectId, projectsTable.id),
              eq(
                projectIntegrationsTable.workspaceId,
                projectsTable.workspaceId
              )
            )
          );

      const getProject = SqlSchema.findOneOption({
        Request: ProjectId,
        Result: ProjectView,
        execute: (id) =>
          selectProjectViews()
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
          selectProjectViews()
            .where(eq(projectsTable.workspaceId, workspaceActor.workspaceId))
            .execute(),
      });

      return ProjectQueries.of({
        getById: Effect.fn("ProjectQueries.getById")(function* (id) {
          return yield* getProject(id).pipe(
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () => new ProjectNotFoundError({ projectId: id })
              )
            )
          );
        }),
        list: listProjects().pipe(
          Effect.orDie,
          Effect.withSpan("ProjectQueries.list")
        ),
      });
    })
  );
}
