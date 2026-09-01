import { Database, workspaceMembersTable } from "@recount/db";
import { RepositoryError, WorkspaceId } from "@recount/kernel";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

import { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberRepositoryShape {
  readonly insert: (params: {
    workspaceId: WorkspaceId;
    workspaceMember: WorkspaceMember;
  }) => Effect.Effect<WorkspaceMember, RepositoryError.Unexpected>;
}

export class WorkspaceMemberRepository extends Context.Service<
  WorkspaceMemberRepository,
  WorkspaceMemberRepositoryShape
>()("@recount/workspace-member/WorkspaceMemberRepository") {
  static readonly layer = Layer.effect(
    WorkspaceMemberRepository,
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

      return WorkspaceMemberRepository.of({
        insert: Effect.fn("WorkspaceMemberRepository.insert")(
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
