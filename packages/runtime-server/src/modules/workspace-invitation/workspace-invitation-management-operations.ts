import type {
  RepositoryError,
  TransactionError,
  WorkspaceInvitationId,
  EmailAddress,
} from "@recount/kernel";
import { UserActor, Transaction, WorkspaceActor } from "@recount/kernel";
import { WorkspaceLookupRepository } from "@recount/modules/workspace";
import type { WorkspaceInvitationNotFoundError } from "@recount/modules/workspace-invitation";
import {
  WorkspaceInvitation,
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotPendingError,
} from "@recount/modules/workspace-invitation";
import { WorkspaceMemberLookupRepository } from "@recount/modules/workspace-member";
import { Mailer } from "@recount/notifications";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

interface WorkspaceInvitationManagementOperationsShape {
  readonly invite: (params: {
    id: WorkspaceInvitationId;
    email: EmailAddress;
  }) => Effect.Effect<
    WorkspaceInvitation,
    | WorkspaceInvitationAlreadyMemberError
    | RepositoryError.Unexpected
    | TransactionError
  >;
  readonly cancel: (
    id: WorkspaceInvitationId
  ) => Effect.Effect<
    void,
    | WorkspaceInvitationNotFoundError
    | WorkspaceInvitationNotPendingError
    | RepositoryError.Unexpected
    | TransactionError
  >;
}

export class WorkspaceInvitationManagementOperations extends Context.Service<
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementOperationsShape
>()("@recount/runtime-server/WorkspaceInvitationManagementOperations") {
  static readonly layer = Layer.effect(
    WorkspaceInvitationManagementOperations,
    Effect.gen(function* () {
      const actor = yield* WorkspaceActor;
      const user = yield* UserActor;
      const workspaceInvitationRepo = yield* WorkspaceInvitationRepository;
      const workspaceLookup = yield* WorkspaceLookupRepository;
      const workspaceMemberLookup = yield* WorkspaceMemberLookupRepository;
      const transaction = yield* Transaction;
      const mailer = yield* Mailer;

      return WorkspaceInvitationManagementOperations.of({
        invite: Effect.fn("WorkspaceInvitationManagementOperations.invite")(
          function* (params: {
            id: WorkspaceInvitationId;
            email: EmailAddress;
          }) {
            const { invitation, workspace } = yield* transaction.run(
              Effect.gen(function* () {
                const targetWorkspace = yield* workspaceLookup
                  .getById(actor.workspaceId)
                  .pipe(
                    Effect.catchTag(
                      "workspace/WorkspaceNotFoundError",
                      Effect.die
                    )
                  );

                const member = yield* workspaceMemberLookup.findByEmail({
                  workspaceId: actor.workspaceId,
                  email: params.email,
                });

                if (Option.isSome(member)) {
                  return yield* new WorkspaceInvitationAlreadyMemberError();
                }

                const pendingInvitations =
                  yield* workspaceInvitationRepo.listPending({
                    email: params.email,
                  });

                yield* Effect.forEach(
                  pendingInvitations,
                  (pendingInvitation) =>
                    workspaceInvitationRepo.update(
                      WorkspaceInvitation.make({
                        ...pendingInvitation,
                        status: "cancelled",
                      })
                    ),
                  { discard: true }
                );

                const now = yield* DateTime.now;

                const freshInvitation = WorkspaceInvitation.make({
                  id: params.id,
                  workspaceId: actor.workspaceId,
                  email: params.email,
                  status: "pending",
                  expiresAt: DateTime.add(now, { days: 7 }),
                });

                const persistedInvitation =
                  yield* workspaceInvitationRepo.insert(freshInvitation);

                return {
                  invitation: persistedInvitation,
                  workspace: targetWorkspace,
                };
              })
            );

            // Delivery is best-effort until durable email delivery is introduced.
            yield* mailer
              .sendWorkspaceInvitation({
                email: invitation.email,
                workspace,
                inviterName: user.fullName,
                invitationId: invitation.id,
              })
              .pipe(
                Effect.catchCause((cause) =>
                  Effect.logError("Workspace invitation delivery failed", cause)
                )
              );

            return invitation;
          }
        ),
        cancel: Effect.fn("WorkspaceInvitationManagementOperations.cancel")(
          function* (id: WorkspaceInvitationId) {
            yield* transaction.run(
              Effect.gen(function* () {
                const invitation = yield* workspaceInvitationRepo.getById(id);

                if (invitation.status !== "pending") {
                  return yield* new WorkspaceInvitationNotPendingError({
                    invitationId: id,
                    status: invitation.status,
                  });
                }

                return yield* workspaceInvitationRepo.update(
                  WorkspaceInvitation.make({
                    ...invitation,
                    status: "cancelled",
                  })
                );
              })
            );
          }
        ),
      });
    })
  );
}
