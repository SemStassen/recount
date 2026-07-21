import { RepositoryError, WorkspaceId } from "@recount/core";
import { Database, projectsTable } from "@recount/db";
import { Project } from "@recount/project";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { ProjectRow } from "./project-row";

const mapRepositoryError = (error: unknown) =>
  new RepositoryError({ cause: error });

interface ProjectQueriesShape {
  readonly list: (params: {
    readonly workspaceId: WorkspaceId;
  }) => Effect.Effect<ReadonlyArray<Project>, RepositoryError>;
}

export class ProjectQueries extends Context.Service<
  ProjectQueries,
  ProjectQueriesShape
>()("@recount/runtime-server/ProjectQueries") {
  static readonly layer = Layer.effect(
    ProjectQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const listProjects = SqlSchema.findAll({
        Request: Schema.Struct({ workspaceId: WorkspaceId }),
        Result: ProjectRow,
        execute: ({ workspaceId }) =>
          database.drizzle
            .select()
            .from(projectsTable)
            .where(eq(projectsTable.workspaceId, workspaceId))
            .execute(),
      });

      return ProjectQueries.of({
        list: (params) =>
          listProjects(params).pipe(
            Effect.mapError(mapRepositoryError),
            Effect.map((projects) =>
              projects.map((project) => Project.make(project))
            )
          ),
      });
    })
  );
}
