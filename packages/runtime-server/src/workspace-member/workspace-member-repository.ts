import { Database, workspaceMembersTable } from "@recount/db";
import {
  WorkspaceMember,
  WorkspaceMemberRepository,
} from "@recount/workspace-member";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapUnexpectedError } from "../sql-errors.ts";

export const WorkspaceMemberRepositoryLayer = Layer.effect(
  WorkspaceMemberRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const insertWorkspaceMember = SqlSchema.findOne({
      Request: Schema.Struct({ workspaceMember: WorkspaceMember }),
      Result: WorkspaceMember,
      execute: ({ workspaceMember }) =>
        database.drizzle
          .insert(workspaceMembersTable)
          .values(workspaceMember)
          .onConflictDoNothing({ target: workspaceMembersTable.id })
          .returning()
          .execute(),
    });

    return WorkspaceMemberRepository.of({
      insert: (workspaceMember) =>
        insertWorkspaceMember({ workspaceMember }).pipe(
          Effect.mapError(mapUnexpectedError)
        ),
    });
  })
);
