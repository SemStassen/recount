import { Database, workspaceInvitationsTable } from "@recount/db";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceInvitationRow } from "./workspace-invitation-row.ts";

const WorkspaceInvitationView = Schema.Struct({
  ...WorkspaceInvitationRow.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

type WorkspaceInvitationView = typeof WorkspaceInvitationView.Type;

interface WorkspaceInvitationManagementQueriesShape {
  readonly listPending: Effect.Effect<ReadonlyArray<WorkspaceInvitationView>>;
}

export class WorkspaceInvitationManagementQueries extends Context.Service<
  WorkspaceInvitationManagementQueries,
  WorkspaceInvitationManagementQueriesShape
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationManagementQueries"
) {
  static readonly layer = Layer.effect(
    WorkspaceInvitationManagementQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const listPending = SqlSchema.findAll({
        Request: Schema.Void,
        Result: WorkspaceInvitationView,
        execute: () =>
          database.drizzle
            .select()
            .from(workspaceInvitationsTable)
            .where(eq(workspaceInvitationsTable.status, "pending"))
            .execute(),
      });

      return WorkspaceInvitationManagementQueries.of({
        listPending: listPending().pipe(
          Effect.orDie,
          Effect.withSpan("WorkspaceInvitationManagementQueries.listPending")
        ),
      });
    })
  );
}
