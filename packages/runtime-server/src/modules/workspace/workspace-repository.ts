import { Database, workspacesTable } from "@recount/db";
import { RepositoryError } from "@recount/kernel";
import { Workspace } from "@recount/modules/workspace";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

import type { WorkspaceNotFoundError } from "./workspace-errors.ts";

interface WorkspaceRepositoryShape {
  readonly insert: (
    workspace: Workspace
  ) => Effect.Effect<Workspace, RepositoryError.Unexpected>;
  readonly update: (
    workspace: Workspace
  ) => Effect.Effect<
    Workspace,
    WorkspaceNotFoundError | RepositoryError.Unexpected
  >;
}

export class WorkspaceRepository extends Context.Service<
  WorkspaceRepository,
  WorkspaceRepositoryShape
>()("@recount/workspace/WorkspaceRepository") {
  static readonly layer = Layer.effect(
    WorkspaceRepository,
    Effect.gen(function* () {
      const database = yield* Database;

      const insertWorkspace = SqlSchema.findOne({
        Request: Workspace,
        Result: Workspace,
        execute: (workspace) =>
          database.drizzle
            .insert(workspacesTable)
            .values(workspace)
            .onConflictDoNothing({ target: workspacesTable.id })
            .returning()
            .execute(),
      });

      const updateWorkspace = SqlSchema.findOne({
        Request: Schema.Struct({
          id: Workspace.fields.id,
          values: Schema.Struct({
            name: Workspace.fields.name,
            slug: Workspace.fields.slug,
          }),
        }),
        Result: Workspace,
        execute: ({ id, values }) =>
          database.drizzle
            .update(workspacesTable)
            .set(values)
            .where(eq(workspacesTable.id, id))
            .returning()
            .execute(),
      });

      return WorkspaceRepository.of({
        insert: Effect.fn("WorkspaceRepository.insert")(function* (workspace) {
          return yield* insertWorkspace(workspace).pipe(
            mapFindOneErrors({
              onEmptyResult: (e) =>
                new RepositoryError.Unexpected({ cause: e }),
            })
          );
        }),
        update: Effect.fn("WorkspaceRepository.update")(function* (workspace) {
          return yield* updateWorkspace({
            id: workspace.id,
            values: workspace,
          }).pipe(
            mapFindOneErrors({
              onEmptyResult: (e) =>
                new RepositoryError.Unexpected({ cause: e }),
            })
          );
        }),
      });
    })
  );
}
