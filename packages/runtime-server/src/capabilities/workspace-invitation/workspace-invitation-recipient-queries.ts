import {
  Database,
  workspaceInvitationsTable,
  workspacesTable,
} from "@recount/db";
import {
  CurrentWorkspaceInvitationStatus,
  WorkspaceInvitationNotFoundError,
  workspaceInvitationStatusAt,
} from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceInvitationRow } from "./workspace-invitation-row.ts";

const WorkspaceInvitationRecipientView = Schema.Struct({
  ...WorkspaceInvitationRow.fields,
  status: CurrentWorkspaceInvitationStatus,
  workspaceName: Schema.String,
});

type WorkspaceInvitationRecipientView =
  typeof WorkspaceInvitationRecipientView.Type;

interface WorkspaceInvitationRecipientQueriesShape {
  readonly getById: (
    id: WorkspaceInvitationId
  ) => Effect.Effect<
    WorkspaceInvitationRecipientView,
    WorkspaceInvitationNotFoundError
  >;
}

export class WorkspaceInvitationRecipientQueries extends Context.Service<
  WorkspaceInvitationRecipientQueries,
  WorkspaceInvitationRecipientQueriesShape
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationRecipientQueries"
) {
  static readonly layer = Layer.effect(
    WorkspaceInvitationRecipientQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const getById = SqlSchema.findOneOption({
        Request: WorkspaceInvitationId,
        Result: Schema.Struct({
          ...WorkspaceInvitationRow.fields,
          workspaceName: Schema.String,
        }),
        execute: (id) =>
          database.drizzle
            .select({
              id: workspaceInvitationsTable.id,
              workspaceId: workspaceInvitationsTable.workspaceId,
              email: workspaceInvitationsTable.email,
              status: workspaceInvitationsTable.status,
              expiresAt: workspaceInvitationsTable.expiresAt,
              workspaceName: workspacesTable.name,
            })
            .from(workspaceInvitationsTable)
            .innerJoin(
              workspacesTable,
              eq(workspacesTable.id, workspaceInvitationsTable.workspaceId)
            )
            .where(eq(workspaceInvitationsTable.id, id))
            .limit(1)
            .execute(),
      });

      return WorkspaceInvitationRecipientQueries.of({
        getById: Effect.fn("WorkspaceInvitationRecipientQueries.getById")(
          function* (id: WorkspaceInvitationId) {
            const invitation = yield* getById(id).pipe(
              Effect.orDie,
              Effect.flatMap(
                Effect.fromOption(
                  () =>
                    new WorkspaceInvitationNotFoundError({ invitationId: id })
                )
              )
            );

            const now = yield* DateTime.now;

            return {
              ...invitation,
              status: workspaceInvitationStatusAt(invitation, now),
            };
          }
        ),
      });
    })
  );
}
