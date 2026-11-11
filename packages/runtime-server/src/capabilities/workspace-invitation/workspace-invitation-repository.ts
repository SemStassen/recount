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
import type { WorkspaceWriteOrder } from "@recount/kernel";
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
  ) => Effect.Effect<
    WorkspaceInvitation,
    WorkspaceInvitationNotFoundError,
    WorkspaceWriteOrder
  >;
  readonly listPending: (params: {
    email: EmailAddress;
  }) => Effect.Effect<
    ReadonlyArray<PendingWorkspaceInvitation>,
    never,
    WorkspaceWriteOrder
  >;
  readonly insert: (
    invitation: WorkspaceInvitation
  ) => Effect.Effect<WorkspaceInvitation, never, WorkspaceWriteOrder>;
  readonly update: (
    invitation: WorkspaceInvitation
  ) => Effect.Effect<WorkspaceInvitation, never, WorkspaceWriteOrder>;
}

export class WorkspaceInvitationRepository extends Context.Service<
  WorkspaceInvitationRepository,
  WorkspaceInvitationRepositoryShape
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationRepository"
) {
  static readonly layer = Layer.effect(
    WorkspaceInvitationRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const getWorkspaceInvitationById = SqlSchema.findOneOption({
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
            .execute(),
      });

      const listPendingWorkspaceInvitations = SqlSchema.findAll({
        Request: Schema.Struct({ email: EmailAddress }),
        Result: PendingWorkspaceInvitationRow,
        execute: ({ email }) =>
          database.drizzle
            .select()
            .from(workspaceInvitationsTable)
            .where(
              and(
                eq(
                  workspaceInvitationsTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(workspaceInvitationsTable.email, email),
                eq(workspaceInvitationsTable.status, "pending")
              )
            )
            .execute(),
      });

      const insertWorkspaceInvitation = SqlSchema.findOne({
        Request: WorkspaceInvitationRow,
        Result: WorkspaceInvitationRow,
        execute: (invitation) =>
          database.drizzle
            .insert(workspaceInvitationsTable)
            .values({ ...invitation, workspaceId: workspaceActor.workspaceId })
            .returning()
            .execute(),
      });

      const updateWorkspaceInvitation = SqlSchema.findOne({
        Request: Schema.Struct({
          id: WorkspaceInvitationId,
          values: WorkspaceInvitationValues,
        }),
        Result: WorkspaceInvitationRow,
        execute: ({ id, values }) =>
          database.drizzle
            .update(workspaceInvitationsTable)
            .set(values)
            .where(
              and(
                eq(workspaceInvitationsTable.id, id),
                eq(
                  workspaceInvitationsTable.workspaceId,
                  workspaceActor.workspaceId
                )
              )
            )
            .returning()
            .execute(),
      });

      return WorkspaceInvitationRepository.of({
        getById: Effect.fn("WorkspaceInvitationRepository.getById")(
          function* (id) {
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
        listPending: Effect.fn("WorkspaceInvitationRepository.listPending")(
          function* (params) {
            return yield* listPendingWorkspaceInvitations(params).pipe(
              Effect.orDie
            );
          }
        ),
        insert: Effect.fn("WorkspaceInvitationRepository.insert")(
          function* (invitation) {
            return yield* insertWorkspaceInvitation(invitation).pipe(
              Effect.orDie
            );
          }
        ),
        update: Effect.fn("WorkspaceInvitationRepository.update")(
          function* (invitation) {
            return yield* updateWorkspaceInvitation({
              id: invitation.id,
              values: invitation,
            }).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
