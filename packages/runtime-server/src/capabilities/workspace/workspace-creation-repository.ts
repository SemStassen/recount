import { Database, workspacesTable } from "@recount/db";
import type { Workspace } from "@recount/domain/workspace";
import { WorkspaceSlugTakenError } from "@recount/domain/workspace";
import { WorkspaceId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import type { Option } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceRow } from "./workspace-row.ts";

interface WorkspaceCreationRepositoryShape {
  readonly findById: (
    workspaceId: WorkspaceId
  ) => Effect.Effect<Option.Option<Workspace>>;
  readonly insert: (
    workspace: Workspace
  ) => Effect.Effect<Workspace, WorkspaceSlugTakenError>;
}

export class WorkspaceCreationRepository extends Context.Service<
  WorkspaceCreationRepository,
  WorkspaceCreationRepositoryShape
>()("@recount/runtime-server/workspace/WorkspaceCreationRepository") {
  static readonly layer = Layer.effect(
    WorkspaceCreationRepository,
    Effect.gen(function* () {
      const database = yield* Database;

      const findWorkspaceById = SqlSchema.findOneOption({
        Request: WorkspaceId,
        Result: WorkspaceRow,
        execute: (workspaceId) =>
          database.drizzle
            .select()
            .from(workspacesTable)
            .where(eq(workspacesTable.id, workspaceId))
            .limit(1)
            .execute(),
      });

      const insertWorkspace = SqlSchema.findOneOption({
        Request: WorkspaceRow,
        Result: WorkspaceRow,
        execute: (workspace) =>
          database.drizzle
            .insert(workspacesTable)
            .values(workspace)
            .onConflictDoNothing({ target: workspacesTable.slug })
            .returning()
            .execute(),
      });

      return WorkspaceCreationRepository.of({
        findById: Effect.fn("WorkspaceCreationRepository.findById")(
          function* (workspaceId) {
            return yield* findWorkspaceById(workspaceId).pipe(Effect.orDie);
          }
        ),
        insert: Effect.fn("WorkspaceCreationRepository.insert")(
          function* (workspace) {
            return yield* insertWorkspace(workspace).pipe(
              Effect.orDie,
              Effect.flatMap(
                Effect.fromOption(
                  () => new WorkspaceSlugTakenError({ slug: workspace.slug })
                )
              )
            );
          }
        ),
      });
    })
  );
}
