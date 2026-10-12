import { Database, workspaceInvitationsTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import type { RepositoryError } from "@recount/kernel";
import type { WorkspaceInvitation } from "@recount/modules/workspace-invitation";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapSqlSchemaErrors } from "#shared/sql-errors.ts";

import { WorkspaceInvitationRow } from "./workspace-invitation-row.ts";

interface WorkspaceInvitationManagementQueriesShape {
  readonly listPending: Effect.Effect<
    ReadonlyArray<WorkspaceInvitation>,
    RepositoryError.Unexpected
  >;
}

export class WorkspaceInvitationManagementQueries extends Context.Service<
  WorkspaceInvitationManagementQueries,
  WorkspaceInvitationManagementQueriesShape
>()("@recount/runtime-server/WorkspaceInvitationManagementQueries") {
  static readonly layer = Layer.effect(
    WorkspaceInvitationManagementQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const actor = yield* WorkspaceActor;

      const listPending = SqlSchema.findAll({
        Request: Schema.Void,
        Result: WorkspaceInvitationRow,
        execute: () =>
          database.drizzle
            .select()
            .from(workspaceInvitationsTable)
            .where(
              and(
                eq(workspaceInvitationsTable.workspaceId, actor.workspaceId),
                eq(workspaceInvitationsTable.status, "pending")
              )
            )
            .execute(),
      });

      return WorkspaceInvitationManagementQueries.of({
        listPending: listPending().pipe(
          mapSqlSchemaErrors,
          Effect.withSpan("WorkspaceInvitationManagementQueries.listPending")
        ),
      });
    })
  );
}
