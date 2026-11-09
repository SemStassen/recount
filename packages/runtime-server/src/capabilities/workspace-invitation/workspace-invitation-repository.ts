import { Database, workspaceInvitationsTable } from "@recount/db";
import type {
  PendingWorkspaceInvitation,
  WorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
import { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import {
  EmailAddress,
  WorkspaceActor,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import {
  PendingWorkspaceInvitationRow,
  WorkspaceInvitationRow,
  WorkspaceInvitationValues,
} from "./workspace-invitation-row.ts";

interface WorkspaceInvitationRepositoryShape {
  readonly getById: (
    id: WorkspaceInvitationId
  ) => Effect.Effect<WorkspaceInvitation, WorkspaceInvitationNotFoundError>;
  readonly listPending: (params: {
    email: EmailAddress;
  }) => Effect.Effect<ReadonlyArray<PendingWorkspaceInvitation>>;
  readonly insert: (
    invitation: WorkspaceInvitation
  ) => Effect.Effect<WorkspaceInvitation>;
  readonly update: (
    invitation: WorkspaceInvitation
  ) => Effect.Effect<WorkspaceInvitation>;
}

export class WorkspaceInvitationRepository extends Context.Service<
  WorkspaceInvitationRepository,
  WorkspaceInvitationRepositoryShape
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationRepository"
) {
  static readonly make = Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getById = SqlSchema.findOneOption({
      Request: WorkspaceInvitationId,
      Result: WorkspaceInvitationRow,
      execute: (id) =>
        database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(
            and(
              eq(workspaceInvitationsTable.id, id),
              eq(
                workspaceInvitationsTable.workspaceId,
                workspaceActor.workspaceId
              )
            )
          )
          .limit(1)
          .for("no key update")
          .execute(),
    });

    const listPending = SqlSchema.findAll({
      Request: Schema.Struct({ email: EmailAddress }),
      Result: PendingWorkspaceInvitationRow,
      execute: (params) =>
        database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(
            and(
              eq(
                workspaceInvitationsTable.workspaceId,
                workspaceActor.workspaceId
              ),
              eq(workspaceInvitationsTable.email, params.email),
              eq(workspaceInvitationsTable.status, "pending")
            )
          )
          .for("no key update")
          .execute(),
    });

    const update = SqlSchema.findOne({
      Request: Schema.Struct({
        invitationId: WorkspaceInvitationId,
        values: WorkspaceInvitationValues,
      }),
      Result: WorkspaceInvitationRow,
      execute: ({ invitationId, values }) =>
        database.drizzle
          .update(workspaceInvitationsTable)
          .set(values)
          .where(
            and(
              eq(workspaceInvitationsTable.id, invitationId),
              eq(
                workspaceInvitationsTable.workspaceId,
                workspaceActor.workspaceId
              )
            )
          )
          .returning()
          .execute(),
    });

    const insert = SqlSchema.findOne({
      Request: WorkspaceInvitationRow,
      Result: WorkspaceInvitationRow,
      execute: (invitation) =>
        database.drizzle
          .insert(workspaceInvitationsTable)
          .values({ ...invitation, workspaceId: workspaceActor.workspaceId })
          .returning()
          .execute(),
    });

    return WorkspaceInvitationRepository.of({
      getById: Effect.fn("WorkspaceInvitationRepository.getById")(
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
      listPending: (params) => listPending(params).pipe(Effect.orDie),
      insert: (invitation) => insert(invitation).pipe(Effect.orDie),
      update: (invitation) =>
        update({ invitationId: invitation.id, values: invitation }).pipe(
          Effect.orDie
        ),
    });
  });

  static readonly layer = Layer.effect(
    WorkspaceInvitationRepository,
    WorkspaceInvitationRepository.make
  );
}
