import { Database, projectsTable } from "@recount/db";
import type { RepositoryError } from "@recount/kernel";
import { Project, ProjectScope } from "@recount/project";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapUnexpectedError } from "../sql-errors.ts";

interface ProjectQueriesShape {
  readonly list: (params: {
    readonly scope: ProjectScope;
  }) => Effect.Effect<ReadonlyArray<Project>, RepositoryError.Unexpected>;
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
        Request: Schema.Struct({ scope: ProjectScope }),
        Result: Project,
        execute: ({ scope }) =>
          database.drizzle
            .select()
            .from(projectsTable)
            .where(eq(projectsTable.workspaceId, scope.workspaceId))
            .execute(),
      });

      return ProjectQueries.of({
        list: (params) =>
          listProjects(params).pipe(Effect.mapError(mapUnexpectedError)),
      });
    })
  );
}
