import {
  Database,
  DatabaseScope,
  withDatabaseScope,
  workspaceInvitationsTable,
  workspacesTable,
} from "@recount/db";
import { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceInvitationRow } from "./workspace-invitation-row.ts";

const WorkspaceInvitationRecipientView = Schema.Struct({
  ...WorkspaceInvitationRow.fields,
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
        Result: WorkspaceInvitationRecipientView,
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
            return yield* getById(id).pipe(
              Effect.orDie,
              withDatabaseScope(
                DatabaseScope.cases.WorkspaceInvitation.make({
                  workspaceInvitationId: id,
                })
              ),
              Effect.flatMap(
                Effect.fromOption(
                  () =>
                    new WorkspaceInvitationNotFoundError({ invitationId: id })
                )
              )
            );
          }
        ),
      });
    })
  );
}
