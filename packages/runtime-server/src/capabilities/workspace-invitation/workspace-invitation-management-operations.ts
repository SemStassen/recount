import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import type { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import {
  WorkspaceInvitation,
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member";
import {
  requirePermission,
  Transaction,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import type {
  InviteWorkspaceMemberCommand,
  RevokeWorkspaceInvitationCommand,
} from "./commands.ts";
import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

interface WorkspaceInvitationManagementOperationsShape {
  readonly invite: (
    command: InviteWorkspaceMemberCommand
  ) => Effect.Effect<
    WorkspaceInvitation,
    AuthorizationError | WorkspaceInvitationAlreadyMemberError
  >;
  readonly revoke: (
    command: RevokeWorkspaceInvitationCommand
  ) => Effect.Effect<
    void,
    | AuthorizationError
    | WorkspaceInvitationNotFoundError
    | WorkspaceInvitationNotPendingError
  >;
}

export class WorkspaceInvitationManagementOperations extends Context.Service<
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementOperationsShape
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationManagementOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceInvitationManagementOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const userActor = yield* UserActor;

      const workspaceInvitationRepository =
        yield* WorkspaceInvitationRepository;

      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const transaction = yield* Transaction;
      const mailer = yield* Mailer;

      return WorkspaceInvitationManagementOperations.of({
        invite: Effect.fn("WorkspaceInvitationManagementOperations.invite")(
          function* (command) {
            yield* requirePermission(workspaceActor, "manageMembers");

            const { invitation, workspace } = yield* transaction.run(
              Effect.gen(function* () {
                const targetWorkspace = yield* workspaceLookupRepository
                  .getById(workspaceActor.workspaceId)
                  .pipe(
                    Effect.catchTag(
                      "workspace/WorkspaceNotFoundError",
                      Effect.die
                    )
                  );

                const member =
                  yield* workspaceMemberLookupRepository.findByEmail({
                    workspaceId: workspaceActor.workspaceId,
                    email: command.email,
                  });

                if (Option.isSome(member)) {
                  return yield* new WorkspaceInvitationAlreadyMemberError();
                }

                const pendingInvitations =
                  yield* workspaceInvitationRepository.listPending({
                    email: command.email,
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
                  { concurrency: 1, discard: true }
                );

                const now = yield* DateTime.now;

                const freshInvitation = WorkspaceInvitation.make({
                  id: command.id,
                  workspaceId: workspaceActor.workspaceId,
                  email: command.email,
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
                inviterName: userActor.fullName,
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
          function* ({ id }) {
            yield* requirePermission(workspaceActor, "manageMembers");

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
