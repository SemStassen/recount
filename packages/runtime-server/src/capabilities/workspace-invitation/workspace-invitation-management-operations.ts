import type { Workspace } from "@recount/domain/workspace";
import type {
  ResendWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
  WorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
import {
  markWorkspaceInvitationRevoked,
  PendingWorkspaceInvitation,
  requirePendingWorkspaceInvitation,
  WorkspaceInvitationAlreadyMemberError,
  workspaceInvitationExpiresAt,
} from "@recount/domain/workspace-invitation";
import * as actionCommands from "@recount/domain/workspace-invitation/action-commands";
import {
  findWorkspaceMemberForEmail,
  WorkspaceMember,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { WorkspaceLookupRepository } from "@recount/domain/workspace/operations";
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperations } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { makeGetActingUser } from "#capabilities/workspace-member";
import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

export class WorkspaceInvitationManagementOperations extends Context.Service<
  WorkspaceInvitationManagementOperations,
  CommandOperations<typeof actionCommands, WorkspaceTransactionError>
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationManagementOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceInvitationManagementOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const workspaceTransaction = yield* WorkspaceTransaction;

      const workspaceInvitationRepository =
        yield* WorkspaceInvitationRepository;

      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const mailer = yield* Mailer;

      const getActingUser = yield* makeGetActingUser;

      const getWorkspace = workspaceLookupRepository
        .getById(workspaceActor.workspaceId)
        .pipe(Effect.catchTag("workspace/WorkspaceNotFoundError", Effect.die));

      const sendInvitationEmail = Effect.fnUntraced(
        function* (
          invitation: WorkspaceInvitation,
          workspace: Pick<Workspace, "id" | "name">,
          inviterName: string
        ) {
          yield* mailer.sendWorkspaceInvitation({
            email: invitation.email,
            workspace,
            inviterName,
            invitationId: invitation.id,
          });
        },
        Effect.catchCause((cause) =>
          Effect.logError("Workspace invitation delivery failed", cause)
        )
      );

      const createPendingInvitation = Effect.fnUntraced(function* (
        command: SendWorkspaceInvitationCommand
      ) {
        const matchingWorkspaceMembers =
          yield* workspaceMemberLookupRepository.listByEmail(command.email);

        const workspaceMember = findWorkspaceMemberForEmail(
          matchingWorkspaceMembers
        );

        if (
          Option.exists(workspaceMember, WorkspaceMember.isAnyOf(["active"]))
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

        const workspace = yield* getWorkspace;

        return { invitation, workspace };
      }, workspaceTransaction.withTransaction);

      const refreshPendingInvitation = Effect.fnUntraced(function* ({
        workspaceInvitationId,
      }: ResendWorkspaceInvitationCommand) {
        const storedInvitation = yield* workspaceInvitationRepository.getById(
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

        const workspace = yield* getWorkspace;

        return { invitation, workspace };
      }, workspaceTransaction.withTransaction);

      return WorkspaceInvitationManagementOperations.of({
        "workspace-invitation/SendWorkspaceInvitation": makeCommandOperation(
          actionCommands.SendWorkspaceInvitationCommand,
          workspaceActor,
          Effect.fnUntraced(function* (command) {
            const { invitation, workspace } =
              yield* createPendingInvitation(command);

            const inviter = yield* getActingUser();

            yield* sendInvitationEmail(invitation, workspace, inviter.fullName);

            return invitation;
          })
        ),
        "workspace-invitation/ResendWorkspaceInvitation": makeCommandOperation(
          actionCommands.ResendWorkspaceInvitationCommand,
          workspaceActor,
          Effect.fnUntraced(function* (command) {
            const { invitation, workspace } =
              yield* refreshPendingInvitation(command);

            const inviter = yield* getActingUser();

            yield* sendInvitationEmail(invitation, workspace, inviter.fullName);

            return invitation;
          })
        ),
        "workspace-invitation/RevokeWorkspaceInvitation": makeCommandOperation(
          actionCommands.RevokeWorkspaceInvitationCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ workspaceInvitationId }) {
            const invitation = yield* workspaceInvitationRepository.getById(
              workspaceInvitationId
            );

            const pendingInvitation =
              yield* requirePendingWorkspaceInvitation(invitation);

            return yield* workspaceInvitationRepository.update(
              markWorkspaceInvitationRevoked(pendingInvitation)
            );
          }, workspaceTransaction.withTransaction)
        ),
      });
    })
  );
}
