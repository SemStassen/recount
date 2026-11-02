import { Database, workspaceInvitationsTable } from "@recount/db";
import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { WorkspaceInvitationRow } from "./workspace-invitation-row.ts";

interface WorkspaceInvitationRecipientRepositoryShape {
  readonly getById: (
    id: WorkspaceInvitationId
  ) => Effect.Effect<WorkspaceInvitation, WorkspaceInvitationNotFoundError>;
  readonly update: (
    invitation: WorkspaceInvitation
  ) => Effect.Effect<WorkspaceInvitation>;
}

/** The recipient workflow authorizes admission using the authenticated User snapshot. */
export class WorkspaceInvitationRecipientRepository extends Context.Service<
  WorkspaceInvitationRecipientRepository,
  WorkspaceInvitationRecipientRepositoryShape
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationRecipientRepository"
) {
  static readonly make = Effect.gen(function* () {
    const database = yield* Database;

    const getById = SqlSchema.findOneOption({
      Request: WorkspaceInvitationId,
      Result: WorkspaceInvitationRow,
      execute: (id) =>
        database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(eq(workspaceInvitationsTable.id, id))
          .limit(1)
          .for("no key update")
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
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () => new WorkspaceInvitationNotFoundError({ invitationId: id })
              )
            )
          );
        }
      ),
      update: Effect.fn("WorkspaceInvitationRecipientRepository.update")(
        (invitation) => update(invitation).pipe(Effect.orDie)
      ),
    });
  });
  static readonly layer = Layer.effect(
    WorkspaceInvitationRecipientRepository,
    WorkspaceInvitationRecipientRepository.make
  );
}
