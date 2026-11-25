import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import {
  markWorkspaceInvitationRevoked,
  PendingWorkspaceInvitation,
  requirePendingWorkspaceInvitation,
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
  WorkspaceInvitationAlreadyMemberError,
  workspaceInvitationExpiresAt,
} from "@recount/domain/workspace-invitation";
import {
  findWorkspaceMemberForEmail,
  WorkspaceMember,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { WorkspaceLookupRepository } from "@recount/domain/workspace/operations";
import {
  makeCommandOperation,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import type {
  CommandOperation,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { WorkspaceTransaction } from "#sync";

import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

interface WorkspaceInvitationManagementOperationsShape {
  readonly send: CommandOperation<
    typeof SendWorkspaceInvitationCommand,
    WorkspaceInvitation,
    WorkspaceAccessDeniedError | WorkspaceBusyError
  >;
  readonly resend: CommandOperation<
    typeof ResendWorkspaceInvitationCommand,
    WorkspaceInvitation,
    WorkspaceAccessDeniedError | WorkspaceBusyError
  >;
  readonly revoke: CommandOperation<
    typeof RevokeWorkspaceInvitationCommand,
    WorkspaceInvitation,
    WorkspaceAccessDeniedError | WorkspaceBusyError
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
      const userActor = yield* UserActor;
      const workspaceActor = yield* WorkspaceActor;
      const workspaceTransaction = yield* WorkspaceTransaction;

      const workspaceInvitationRepository =
        yield* WorkspaceInvitationRepository;

      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const mailer = yield* Mailer;

      const sendInvitationEmail = Effect.fnUntraced(
        function* (invitation: WorkspaceInvitation) {
          const workspace = yield* workspaceLookupRepository
            .getById(workspaceActor.workspaceId)
            .pipe(
              Effect.catchTag("workspace/WorkspaceNotFoundError", Effect.die)
            );

          yield* mailer.sendWorkspaceInvitation({
            email: invitation.email,
            workspace,
            inviterName: userActor.fullName,
            invitationId: invitation.id,
          });
        },
        Effect.catchCause((cause) =>
          Effect.logError("Workspace invitation delivery failed", cause)
        )
      );

      return WorkspaceInvitationManagementOperations.of({
        send: makeCommandOperation(
          SendWorkspaceInvitationCommand,
          workspaceActor,
          Effect.fn("WorkspaceInvitationManagementOperations.send")(
            function* (command) {
              const invitation = yield* workspaceTransaction.run(
                SendWorkspaceInvitationCommand,
                Effect.gen(function* () {
                  const matchingWorkspaceMembers =
                    yield* workspaceMemberLookupRepository.listByEmail(
                      command.email
                    );

                  const workspaceMember = findWorkspaceMemberForEmail(
                    matchingWorkspaceMembers
                  );

                  if (
                    Option.exists(
                      workspaceMember,
                      WorkspaceMember.isAnyOf(["active"])
                    )
                  ) {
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
                        markWorkspaceInvitationRevoked(pendingInvitation)
                      ),
                    { concurrency: 1, discard: true }
                  );

                  const now = yield* DateTime.now;

                  return yield* workspaceInvitationRepository.insert(
                    PendingWorkspaceInvitation.make({
                      id: command.workspaceInvitationId,
                      workspaceId: workspaceActor.workspaceId,
                      email: command.email,
                      inactiveWorkspaceMemberId: workspaceMember.pipe(
                        Option.filter(WorkspaceMember.isAnyOf(["inactive"])),
                        Option.map(({ id }) => id),
                        Option.getOrNull
                      ),
                      status: "pending",
                      expiresAt: workspaceInvitationExpiresAt(now),
                    })
                  );
                })
              );

              yield* sendInvitationEmail(invitation);

              return invitation;
            }
          )
        ),
        resend: makeCommandOperation(
          ResendWorkspaceInvitationCommand,
          workspaceActor,
          Effect.fn("WorkspaceInvitationManagementOperations.resend")(
            function* ({ workspaceInvitationId }) {
              const invitation = yield* workspaceTransaction.run(
                ResendWorkspaceInvitationCommand,
                Effect.gen(function* () {
                  const storedInvitation =
                    yield* workspaceInvitationRepository.getById(
                      workspaceInvitationId
                    );

                  const pendingInvitation =
                    yield* requirePendingWorkspaceInvitation(storedInvitation);

                  const now = yield* DateTime.now;

                  return yield* workspaceInvitationRepository.update(
                    PendingWorkspaceInvitation.make({
                      ...pendingInvitation,
                      expiresAt: workspaceInvitationExpiresAt(now),
                    })
                  );
                })
              );

              yield* sendInvitationEmail(invitation);

              return invitation;
            }
          )
        ),
        revoke: makeCommandOperation(
          RevokeWorkspaceInvitationCommand,
          workspaceActor,
          Effect.fn("WorkspaceInvitationManagementOperations.revoke")(
            function* ({ workspaceInvitationId }) {
              return yield* workspaceTransaction.run(
                RevokeWorkspaceInvitationCommand,
                Effect.gen(function* () {
                  const invitation =
                    yield* workspaceInvitationRepository.getById(
                      workspaceInvitationId
                    );

                  const pendingInvitation =
                    yield* requirePendingWorkspaceInvitation(invitation);

                  return yield* workspaceInvitationRepository.update(
                    markWorkspaceInvitationRevoked(pendingInvitation)
                  );
                })
              );
            }
          )
        ),
      });
    })
  );
}
