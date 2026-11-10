import {
  Database,
  DatabaseScope,
  withDatabaseScope,
  workspaceInvitationsTable,
} from "@recount/db";
import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import { WorkspaceId, WorkspaceInvitationId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema, Struct } from "effect";
import { SqlSchema } from "effect/sql";

import {
  WorkspaceInvitationRow,
  WorkspaceInvitationValues,
} from "./workspace-invitation-row.ts";

interface WorkspaceInvitationRecipientRepositoryShape {
  /** Reads the invitation's Workspace in its own scope, before the recipient joins that Workspace's scope. */
  readonly getWorkspaceId: (
    id: WorkspaceInvitationId
  ) => Effect.Effect<WorkspaceId, WorkspaceInvitationNotFoundError>;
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

    const getWorkspaceId = SqlSchema.findOneOption({
      Request: WorkspaceInvitationId,
      Result: WorkspaceInvitationRow.mapFields(Struct.pick(["workspaceId"])),
      execute: (id) =>
        database.drizzle
          .select({ workspaceId: workspaceInvitationsTable.workspaceId })
          .from(workspaceInvitationsTable)
          .where(eq(workspaceInvitationsTable.id, id))
          .limit(1)
          .execute(),
    });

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
      Request: Schema.Struct({
        invitationId: WorkspaceInvitationId,
        workspaceId: WorkspaceId,
        values: WorkspaceInvitationValues,
      }),
      Result: WorkspaceInvitationRow,
      execute: ({ invitationId, workspaceId, values }) =>
        database.drizzle
          .update(workspaceInvitationsTable)
          .set(values)
          .where(
            and(
              eq(workspaceInvitationsTable.id, invitationId),
              eq(workspaceInvitationsTable.workspaceId, workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    return WorkspaceInvitationRecipientRepository.of({
      getWorkspaceId: Effect.fn(
        "WorkspaceInvitationRecipientRepository.getWorkspaceId"
      )(function* (id) {
        const row = yield* getWorkspaceId(id).pipe(
          Effect.orDie,
          withDatabaseScope(
            DatabaseScope.cases.WorkspaceInvitation.make({
              workspaceInvitationId: id,
            })
          ),
          Effect.flatMap(
            Effect.fromOption(
              () => new WorkspaceInvitationNotFoundError({ invitationId: id })
            )
          )
        );

        return row.workspaceId;
      }),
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
        (invitation) =>
          update({
            invitationId: invitation.id,
            workspaceId: invitation.workspaceId,
            values: invitation,
          }).pipe(Effect.orDie)
      ),
    });
  });
  static readonly layer = Layer.effect(
    WorkspaceInvitationRecipientRepository,
    WorkspaceInvitationRecipientRepository.make
  );
}
