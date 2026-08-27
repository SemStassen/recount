import { Database, projectsTable } from "@recount/db";
import type { RepositoryError } from "@recount/kernel";
import { Project } from "@recount/project";
import { WorkspaceContext } from "@recount/protocol";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapSqlSchemaErrors } from "../sql-errors.ts";

interface ProjectQueriesShape {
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

      const workspaceContext = yield* WorkspaceContext;

      const listProjects = SqlSchema.findAll({
        Request: Schema.Void,
        Result: Project,
        execute: () =>
          database.drizzle
            .select()
            .from(projectsTable)
            .where(eq(projectsTable.workspaceId, workspaceContext.workspace.id))
            .execute(),
      });

      return ProjectQueries.of({
        list: Effect.fn("ProjectQueries.list")(function* () {
          return yield* listProjects().pipe(mapSqlSchemaErrors);
        }),
      });
    })
  );
}
