import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import type { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import {
  WorkspaceInvitation,
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member";
import type { WorkspaceInvitationId, EmailAddress } from "@recount/kernel";
import { UserActor, Transaction, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

interface WorkspaceInvitationManagementOperationsShape {
  readonly invite: (params: {
    id: WorkspaceInvitationId;
    email: EmailAddress;
  }) => Effect.Effect<
    WorkspaceInvitation,
    WorkspaceInvitationAlreadyMemberError
  >;
  readonly revoke: (
    id: WorkspaceInvitationId
  ) => Effect.Effect<
    void,
    WorkspaceInvitationNotFoundError | WorkspaceInvitationNotPendingError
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

      const workspaceInvitationRepository =
        yield* WorkspaceInvitationRepository;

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
                  yield* workspaceInvitationRepository.listPending({
                    email: params.email,
                  });

                yield* Effect.forEach(
                  pendingInvitations,
                  (pendingInvitation) =>
                    workspaceInvitationRepository.update(
                      WorkspaceInvitation.make({
                        ...pendingInvitation,
                        status: "revoked",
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
                  yield* workspaceInvitationRepository.insert(freshInvitation);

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
        revoke: Effect.fn("WorkspaceInvitationManagementOperations.revoke")(
          function* (id: WorkspaceInvitationId) {
            yield* transaction.run(
              Effect.gen(function* () {
                const invitation =
                  yield* workspaceInvitationRepository.getById(id);

                if (invitation.status !== "pending") {
                  return yield* new WorkspaceInvitationNotPendingError({
                    invitationId: id,
                    status: invitation.status,
                  });
                }

                return yield* workspaceInvitationRepository.update(
                  WorkspaceInvitation.make({
                    ...invitation,
                    status: "revoked",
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
