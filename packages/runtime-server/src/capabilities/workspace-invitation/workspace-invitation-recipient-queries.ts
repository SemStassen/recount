import {
  Database,
  workspaceInvitationsTable,
  workspacesTable,
} from "@recount/db";
import { Workspace } from "@recount/domain/workspace";
import { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationId } from "@recount/kernel";
import { eq, getTableColumns } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceInvitationRow } from "./workspace-invitation-row.ts";

const WorkspaceInvitationRecipientView = Schema.Struct({
  ...WorkspaceInvitationRow.fields,
  workspaceName: Workspace.fields.name,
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

      const getWorkspaceInvitationById = SqlSchema.findOneOption({
        Request: WorkspaceInvitationId,
        Result: WorkspaceInvitationRecipientView,
        execute: (id) =>
          database.drizzle
            .select({
              ...getTableColumns(workspaceInvitationsTable),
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
            return yield* getWorkspaceInvitationById(id).pipe(
              Effect.orDie,
              Effect.flatMap(
                Effect.fromOption(
                  () =>
                    new WorkspaceInvitationNotFoundError({
                      workspaceInvitationId: id,
                    })
                )
              )
            );
          }
        ),
      });
    })
  );
}
