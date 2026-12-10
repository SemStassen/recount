import { Database, projectsTable, projectLinksTable } from "@recount/db";
import { IntegrationProvider } from "@recount/domain/connector";
import { ProjectNotFoundError } from "@recount/domain/project";
import { ProjectId, requirePermission, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, eq, getTableColumns } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { ProjectRow } from "./project-row.ts";

const ProjectView = Schema.Struct({
  ...ProjectRow.fields,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: IntegrationProvider,
    })
  ),
});

type ProjectView = typeof ProjectView.Type;

interface ProjectQueriesShape {
  readonly getById: (
    id: ProjectId
  ) => Effect.Effect<ProjectView, AuthorizationError | ProjectNotFoundError>;
  readonly list: Effect.Effect<ReadonlyArray<ProjectView>, AuthorizationError>;
}

export class ProjectQueries extends Context.Service<
  ProjectQueries,
  ProjectQueriesShape
>()("@recount/runtime-server/project/ProjectQueries") {
  static readonly layer = Layer.effect(
    ProjectQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const workspaceActor = yield* WorkspaceActor;

      const getProject = SqlSchema.findOneOption({
        Request: ProjectId,
        Result: ProjectView,
        execute: (id) =>
          database.drizzle
            .select({
              ...getTableColumns(projectsTable),
              externalProject: {
                provider: projectLinksTable.provider,
              },
            })
            .from(projectsTable)
            .leftJoin(
              projectLinksTable,
              and(
                eq(projectLinksTable.projectId, projectsTable.id),
                eq(projectLinksTable.workspaceId, projectsTable.workspaceId)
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
                provider: projectLinksTable.provider,
              },
            })
            .from(projectsTable)
            .leftJoin(
              projectLinksTable,
              and(
                eq(projectLinksTable.projectId, projectsTable.id),
                eq(projectLinksTable.workspaceId, projectsTable.workspaceId)
              )
            )
            .where(eq(projectsTable.workspaceId, workspaceActor.workspaceId))
            .execute(),
      });

      return ProjectQueries.of({
        getById: Effect.fn("ProjectQueries.getById")(function* (id) {
          yield* requirePermission(workspaceActor, "project:read");

          return yield* getProject(id).pipe(
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () => new ProjectNotFoundError({ projectId: id })
              )
            )
          );
        }),
        list: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "project:read");

          return yield* listProjects().pipe(Effect.orDie);
        }).pipe(Effect.withSpan("ProjectQueries.list")),
      });
    })
  );
}
