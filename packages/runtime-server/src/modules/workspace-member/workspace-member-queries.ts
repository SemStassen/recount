import { Database, workspaceMembersTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import type { RepositoryError } from "@recount/kernel";
import { WorkspaceMember } from "@recount/modules/workspace-member";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapSqlSchemaErrors } from "#shared/sql-errors.ts";

const WorkspaceMemberView = Schema.Struct({
  ...WorkspaceMember.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

type WorkspaceMemberView = typeof WorkspaceMemberView.Type;

interface WorkspaceMemberQueriesShape {
  readonly list: Effect.Effect<
    ReadonlyArray<WorkspaceMemberView>,
    RepositoryError.Unexpected
  >;
}

export class WorkspaceMemberQueries extends Context.Service<
  WorkspaceMemberQueries,
  WorkspaceMemberQueriesShape
>()("@recount/runtime-server/WorkspaceMemberQueries") {
  static readonly layer = Layer.effect(
    WorkspaceMemberQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const listWorkspaceMembers = SqlSchema.findAll({
        Request: Schema.Void,
        Result: WorkspaceMemberView,
        execute: () =>
          database.drizzle
            .select({
              id: workspaceMembersTable.id,
              userId: workspaceMembersTable.userId,
              role: workspaceMembersTable.role,
              username: workspaceMembersTable.username,
              createdAt: workspaceMembersTable.createdAt,
            })
            .from(workspaceMembersTable)
            .where(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId)
            )
            .execute(),
      });

      return WorkspaceMemberQueries.of({
        list: listWorkspaceMembers().pipe(
          mapSqlSchemaErrors,
          Effect.withSpan("WorkspaceMemberQueries.list")
        ),
      });
    })
  );
}
