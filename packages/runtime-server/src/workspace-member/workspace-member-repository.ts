import { Database, workspaceMembersTable } from "@recount/db";
import { RepositoryError, WorkspaceId } from "@recount/kernel";
import {
  WorkspaceMember,
  WorkspaceMemberRepository,
} from "@recount/workspace-member";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors } from "../sql-errors.ts";

export const WorkspaceMemberRepositoryLayer = Layer.effect(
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
      insert: Effect.fn("WorkspaceMemberRepository.insert")(function* (params) {
        return yield* insertWorkspaceMember(params).pipe(
          mapFindOneErrors({
            onEmptyResult: (e) => new RepositoryError.Unexpected({ cause: e }),
          })
        );
      }),
    });
  })
);
