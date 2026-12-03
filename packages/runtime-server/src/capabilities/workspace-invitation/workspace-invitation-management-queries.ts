import { Database, workspaceInvitationsTable } from "@recount/db";
import { requirePermission, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceInvitationRow } from "./workspace-invitation-row.ts";

const WorkspaceInvitationView = Schema.Struct({
  ...WorkspaceInvitationRow.fields,
  createdAt: Schema.DateTimeUtcFromDate,
});

type WorkspaceInvitationView = typeof WorkspaceInvitationView.Type;

interface WorkspaceInvitationManagementQueriesShape {
  readonly listPending: Effect.Effect<
    ReadonlyArray<WorkspaceInvitationView>,
    AuthorizationError
  >;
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
      const workspaceActor = yield* WorkspaceActor;

      const listPendingWorkspaceInvitations = SqlSchema.findAll({
        Request: Schema.Void,
        Result: WorkspaceInvitationView,
        execute: () =>
          database.drizzle
            .select()
            .from(workspaceInvitationsTable)
            .where(
              and(
                eq(
                  workspaceInvitationsTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(workspaceInvitationsTable.status, "pending")
              )
            )
            .execute(),
      });

      return WorkspaceInvitationManagementQueries.of({
        listPending: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "workspace-member:write");

          return yield* listPendingWorkspaceInvitations().pipe(Effect.orDie);
        }).pipe(
          Effect.withSpan("WorkspaceInvitationManagementQueries.listPending")
        ),
      });
    })
  );
}
