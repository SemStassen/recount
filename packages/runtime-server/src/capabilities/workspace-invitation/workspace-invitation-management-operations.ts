import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import {
  PendingWorkspaceInvitation,
  requirePendingWorkspaceInvitation,
  markWorkspaceInvitationRevoked,
  WorkspaceInvitationAlreadyMemberError,
  workspaceInvitationExpiresAt,
} from "@recount/domain/workspace-invitation";
import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import {
  findWorkspaceMemberForEmail,
  WorkspaceMember,
  WorkspaceMemberLookupRepository,
} from "@recount/domain/workspace-member";
import {
  makeCommandOperation,
  Transaction,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import {
  InviteWorkspaceMemberCommand,
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
} from "./commands.ts";
import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

interface WorkspaceInvitationManagementOperationsShape {
  readonly invite: CommandOperation<
    typeof InviteWorkspaceMemberCommand,
    WorkspaceInvitation
  >;
  readonly resend: CommandOperation<
    typeof ResendWorkspaceInvitationCommand,
    WorkspaceInvitation
  >;
  readonly revoke: CommandOperation<
    typeof RevokeWorkspaceInvitationCommand,
    WorkspaceInvitation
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

      // Delivery is best-effort until durable email delivery is introduced.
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
        invite: makeCommandOperation(
          InviteWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceInvitationManagementOperations.invite")(
            function* ({ input }) {
              const invitation = yield* transaction.runInWorkspace(
                workspaceActor.workspaceId
              )(
                Effect.gen(function* () {
                  const matchingWorkspaceMembers =
                    yield* workspaceMemberLookupRepository.listByEmail({
                      workspaceId: workspaceActor.workspaceId,
                      email: input.email,
                    });

                  const workspaceMember = findWorkspaceMemberForEmail(
                    matchingWorkspaceMembers
                  );

                  if (
                    Option.exists(
                      workspaceMember,
                      WorkspaceMember.guards.active
                    )
                  ) {
                    return yield* new WorkspaceInvitationAlreadyMemberError();
                  }

                  const pendingInvitations =
                    yield* workspaceInvitationRepository.listPending({
                      email: input.email,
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
                      id: input.id,
                      workspaceId: workspaceActor.workspaceId,
                      email: input.email,
                      importedWorkspaceMemberId: workspaceMember.pipe(
                        Option.filter(WorkspaceMember.guards.imported),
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
            function* ({ input: { id } }) {
              const invitation = yield* transaction.runInWorkspace(
                workspaceActor.workspaceId
              )(
                Effect.gen(function* () {
                  const storedInvitation =
                    yield* workspaceInvitationRepository.getById(id);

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
            function* ({ input: { id } }) {
              const invitation =
                yield* workspaceInvitationRepository.getById(id);

              const pendingInvitation =
                yield* requirePendingWorkspaceInvitation(invitation);

              return yield* workspaceInvitationRepository.update(
                markWorkspaceInvitationRevoked(pendingInvitation)
              );
            },
            transaction.runInWorkspace(workspaceActor.workspaceId)
          )
        ),
      });
    })
  );
}
