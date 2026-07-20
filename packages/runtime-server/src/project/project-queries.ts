import { RepositoryError } from "@recount/core";
import { Database, projectsTable } from "@recount/db";
import { Project, ProjectScope } from "@recount/project";
import { and, eq, isNull } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { ProjectRow } from "./project-row";

interface ProjectQueriesShape {
  readonly available: (params: {
    scope: ProjectScope;
  }) => Effect.Effect<ReadonlyArray<Project>, RepositoryError>;
  readonly all: (params: {
    scope: ProjectScope;
  }) => Effect.Effect<ReadonlyArray<Project>, RepositoryError>;
}

export class ProjectQueries extends Context.Service<
  ProjectQueries,
  ProjectQueriesShape
>()("@recount/runtime-server/ProjectQueries") {}

export const layer = Layer.effect(
  ProjectQueries,
  Effect.gen(function* () {
    const database = yield* Database;

    const listAvailableProjects = SqlSchema.findAll({
      Request: Schema.Struct({
        scope: ProjectScope,
      }),
      Result: ProjectRow,
      execute: ({ scope }) =>
        database.drizzle
          .select()
          .from(projectsTable)
          .where(
            and(
              eq(projectsTable.workspaceId, scope.workspaceId),
              isNull(projectsTable.archivedAt)
            )
          )
          .execute(),
    });

    const listAllProjects = SqlSchema.findAll({
      Request: Schema.Struct({
        scope: ProjectScope,
      }),
      Result: ProjectRow,
      execute: ({ scope }) =>
        database.drizzle
          .select()
          .from(projectsTable)
          .where(and(eq(projectsTable.workspaceId, scope.workspaceId)))
          .execute(),
    });

    return ProjectQueries.of({
      available: (params) =>
        listAvailableProjects(params).pipe(
          Effect.catchTags({
            EffectDrizzleQueryError: (e) =>
              Effect.fail(new RepositoryError({ cause: e })),
            SchemaError: (e) => Effect.fail(new RepositoryError({ cause: e })),
          }),
          Effect.map((projects) =>
            projects.map((project) => Project.make(project))
          )
        ),
      all: (params) =>
        listAllProjects(params).pipe(
          Effect.catchTags({
            EffectDrizzleQueryError: (e) =>
              Effect.fail(new RepositoryError({ cause: e })),
            SchemaError: (e) => Effect.fail(new RepositoryError({ cause: e })),
          }),
          Effect.map((projects) =>
            projects.map((project) => Project.make(project))
          )
        ),
    });
  })
);
