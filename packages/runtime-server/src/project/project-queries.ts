import type { AuthorizationDeniedError } from "@recount/authorization";
import { Authorization, Permissions } from "@recount/authorization";
import type { WorkspaceRole } from "@recount/core";
import { RepositoryError, WorkspaceId } from "@recount/core";
import { Database, projectsTable } from "@recount/db";
import { Project } from "@recount/project";
import { and, eq, isNull } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { ProjectRow } from "./project-row";

interface ProjectQueryParams {
  readonly workspaceId: WorkspaceId;
  readonly role: WorkspaceRole;
}

interface ProjectQueriesShape {
  readonly available: (
    params: ProjectQueryParams
  ) => Effect.Effect<
    ReadonlyArray<Project>,
    AuthorizationDeniedError | RepositoryError
  >;
  readonly all: (
    params: ProjectQueryParams
  ) => Effect.Effect<
    ReadonlyArray<Project>,
    AuthorizationDeniedError | RepositoryError
  >;
}

export class ProjectQueries extends Context.Service<
  ProjectQueries,
  ProjectQueriesShape
>()("@recount/runtime-server/ProjectQueries") {}

export const layer = Layer.effect(
  ProjectQueries,
  Effect.gen(function* () {
    const authorization = yield* Authorization;
    const database = yield* Database;

    const listAvailableProjects = SqlSchema.findAll({
      Request: Schema.Struct({
        workspaceId: WorkspaceId,
      }),
      Result: ProjectRow,
      execute: ({ workspaceId }) =>
        database.drizzle
          .select()
          .from(projectsTable)
          .where(
            and(
              eq(projectsTable.workspaceId, workspaceId),
              isNull(projectsTable.archivedAt)
            )
          )
          .execute(),
    });

    const listAllProjects = SqlSchema.findAll({
      Request: Schema.Struct({
        workspaceId: WorkspaceId,
      }),
      Result: ProjectRow,
      execute: ({ workspaceId }) =>
        database.drizzle
          .select()
          .from(projectsTable)
          .where(and(eq(projectsTable.workspaceId, workspaceId)))
          .execute(),
    });

    return ProjectQueries.of({
      available: ({ workspaceId, role }) =>
        Effect.gen(function* () {
          yield* authorization.require({
            permission: Permissions.Project.View,
            role,
          });
          return yield* listAvailableProjects({ workspaceId }).pipe(
            Effect.catchTags({
              EffectDrizzleQueryError: (e) =>
                Effect.fail(new RepositoryError({ cause: e })),
              SchemaError: (e) =>
                Effect.fail(new RepositoryError({ cause: e })),
            }),
            Effect.map((projects) =>
              projects.map((project) => Project.make(project))
            )
          );
        }),
      all: ({ workspaceId, role }) =>
        Effect.gen(function* () {
          yield* authorization.require({
            permission: Permissions.Project.Manage,
            role,
          });
          return yield* listAllProjects({ workspaceId }).pipe(
            Effect.catchTags({
              EffectDrizzleQueryError: (e) =>
                Effect.fail(new RepositoryError({ cause: e })),
              SchemaError: (e) =>
                Effect.fail(new RepositoryError({ cause: e })),
            }),
            Effect.map((projects) =>
              projects.map((project) => Project.make(project))
            )
          );
        }),
    });
  })
).pipe(Layer.provide(Authorization.layer));
