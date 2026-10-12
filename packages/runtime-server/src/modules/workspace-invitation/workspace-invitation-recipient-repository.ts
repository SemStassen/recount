import { Database, workspaceInvitationsTable } from "@recount/db";
import { WorkspaceInvitationId, RepositoryError } from "@recount/kernel";
import type { WorkspaceInvitation } from "@recount/modules/workspace-invitation";
import { WorkspaceInvitationNotFoundError } from "@recount/modules/workspace-invitation";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

import { WorkspaceInvitationRow } from "./workspace-invitation-row.ts";

interface WorkspaceInvitationRecipientRepositoryShape {
  readonly getById: (
    id: WorkspaceInvitationId
  ) => Effect.Effect<
    WorkspaceInvitation,
    WorkspaceInvitationNotFoundError | RepositoryError.Unexpected
  >;
  readonly update: (
    invitation: WorkspaceInvitation
  ) => Effect.Effect<WorkspaceInvitation, RepositoryError.Unexpected>;
}

/** The recipient workflow authorizes admission using the authenticated User snapshot. */
export class WorkspaceInvitationRecipientRepository extends Context.Service<
  WorkspaceInvitationRecipientRepository,
  WorkspaceInvitationRecipientRepositoryShape
>()("@recount/runtime-server/WorkspaceInvitationRecipientRepository") {
  static readonly make = Effect.gen(function* () {
    const database = yield* Database;

    const getById = SqlSchema.findOne({
      Request: WorkspaceInvitationId,
      Result: WorkspaceInvitationRow,
      execute: (id) =>
        database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(eq(workspaceInvitationsTable.id, id))
          .limit(1)
          .execute(),
    });

    const update = SqlSchema.findOne({
      Request: WorkspaceInvitationRow,
      Result: WorkspaceInvitationRow,
      execute: (invitation) =>
        database.drizzle
          .update(workspaceInvitationsTable)
          .set({
            email: invitation.email,
            status: invitation.status,
            expiresAt: invitation.expiresAt,
          })
          .where(
            and(
              eq(workspaceInvitationsTable.id, invitation.id),
              eq(workspaceInvitationsTable.workspaceId, invitation.workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    return WorkspaceInvitationRecipientRepository.of({
      getById: Effect.fn("WorkspaceInvitationRecipientRepository.getById")(
        function* (id) {
          return yield* getById(id).pipe(
            mapFindOneErrors({
              onEmptyResult: () =>
                new WorkspaceInvitationNotFoundError({ invitationId: id }),
            })
          );
        }
      ),
      update: Effect.fn("WorkspaceInvitationRecipientRepository.update")(
        (invitation) =>
          update(invitation).pipe(
            mapFindOneErrors({
              onEmptyResult: (cause) =>
                new RepositoryError.Unexpected({ cause }),
            })
          )
      ),
    });
  });
  static readonly layer = Layer.effect(
    WorkspaceInvitationRecipientRepository,
    WorkspaceInvitationRecipientRepository.make
  );
}
