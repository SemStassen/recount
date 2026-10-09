import { Database, workspaceMembersTable } from "@recount/db";
import { RepositoryError, WorkspaceId } from "@recount/kernel";
import { WorkspaceMember } from "@recount/modules/workspace-member";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

interface WorkspaceMemberCreationRepositoryShape {
  readonly insert: (params: {
    workspaceId: WorkspaceId;
    workspaceMember: WorkspaceMember;
  }) => Effect.Effect<WorkspaceMember, RepositoryError.Unexpected>;
}

export class WorkspaceMemberCreationRepository extends Context.Service<
  WorkspaceMemberCreationRepository,
  WorkspaceMemberCreationRepositoryShape
>()("@recount/workspace-member/WorkspaceMemberCreationRepository") {
  static readonly layer = Layer.effect(
    WorkspaceMemberCreationRepository,
    Effect.gen(function* () {
      const database = yield* Database;

      const insertWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          workspaceMember: WorkspaceMember,
        }),
        Result: WorkspaceMember,
        execute: ({ workspaceId, workspaceMember }) =>
          database.drizzle
            .insert(workspaceMembersTable)
            .values({
              ...workspaceMember,
              workspaceId,
            })
            .onConflictDoNothing({ target: workspaceMembersTable.id })
            .returning()
            .execute(),
      });

      return WorkspaceMemberCreationRepository.of({
        insert: Effect.fn("WorkspaceMemberCreationRepository.insert")(
          function* (params) {
            return yield* insertWorkspaceMember(params).pipe(
              mapFindOneErrors({
                onEmptyResult: (e) =>
                  new RepositoryError.Unexpected({ cause: e }),
              })
            );
          }
        ),
      });
    })
  );
}
