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
import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import {
  findWorkspaceMemberForEmail,
  WorkspaceMember,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { WorkspaceLookupRepository } from "@recount/domain/workspace/operations";
import {
  AuthorizationError,
  makeCommandOperation,
  Transaction,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { WorkspaceActorVerifier } from "@recount/sync/server";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

interface WorkspaceInvitationManagementOperationsShape {
  readonly send: CommandOperation<
    typeof SendWorkspaceInvitationCommand,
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
      const workspaceActorVerifier = yield* WorkspaceActorVerifier;
      const userActor = yield* UserActor;

      const workspaceInvitationRepository =
        yield* WorkspaceInvitationRepository;

      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const transaction = yield* Transaction;
      const mailer = yield* Mailer;

      const withTransaction = transaction.withTransaction(
        workspaceActor.workspaceId
      );

      const verifyManageMembersInTransaction = Effect.gen(function* () {
        const verifiedActor =
          yield* workspaceActorVerifier.verifyActiveActor.pipe(
            Effect.mapError(() => new AuthorizationError())
          );

        yield* SendWorkspaceInvitationCommand.access.authorize(verifiedActor);
      });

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
          Effect.fn("WorkspaceInvitationManagementOperations.send")(function* (
            command
          ) {
            yield* verifyManageMembersInTransaction;

            const matchingWorkspaceMembers =
              yield* workspaceMemberLookupRepository.listByEmail(command.email);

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

            const invitation = yield* workspaceInvitationRepository.insert(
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

            yield* transaction.afterCommit(sendInvitationEmail(invitation));

            return invitation;
          }, withTransaction)
        ),
        resend: makeCommandOperation(
          ResendWorkspaceInvitationCommand,
          workspaceActor,
          Effect.fn("WorkspaceInvitationManagementOperations.resend")(
            function* ({ workspaceInvitationId }) {
              yield* verifyManageMembersInTransaction;

              const storedInvitation =
                yield* workspaceInvitationRepository.getById(
                  workspaceInvitationId
                );

              const pendingInvitation =
                yield* requirePendingWorkspaceInvitation(storedInvitation);

              const now = yield* DateTime.now;

              const invitation = yield* workspaceInvitationRepository.update(
                PendingWorkspaceInvitation.make({
                  ...pendingInvitation,
                  expiresAt: workspaceInvitationExpiresAt(now),
                })
              );

              yield* transaction.afterCommit(sendInvitationEmail(invitation));

              return invitation;
            },
            withTransaction
          )
        ),
        revoke: makeCommandOperation(
          RevokeWorkspaceInvitationCommand,
          workspaceActor,
          Effect.fn("WorkspaceInvitationManagementOperations.revoke")(
            function* ({ workspaceInvitationId }) {
              yield* verifyManageMembersInTransaction;

              const invitation = yield* workspaceInvitationRepository.getById(
                workspaceInvitationId
              );

              const pendingInvitation =
                yield* requirePendingWorkspaceInvitation(invitation);

              return yield* workspaceInvitationRepository.update(
                markWorkspaceInvitationRevoked(pendingInvitation)
              );
            },
            withTransaction
          )
        ),
      });
    })
  );
}
