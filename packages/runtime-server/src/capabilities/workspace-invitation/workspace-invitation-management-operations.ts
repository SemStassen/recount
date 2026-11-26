import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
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
import { WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { makeGetActingUser } from "#capabilities/workspace-member";
import { makeWorkspaceActionOperation } from "#command/workspace-action-operation";
import type { WorkspaceActionOperations } from "#command/workspace-action-operation";

import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

export class WorkspaceInvitationManagementOperations extends Context.Service<
  WorkspaceInvitationManagementOperations,
  WorkspaceActionOperations<typeof actionCommands>
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationManagementOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceInvitationManagementOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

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

      const sendInvitationEmail = Effect.fnUntraced(function* (
        invitation: WorkspaceInvitation
      ) {
        const workspace = yield* getWorkspace;
        const inviter = yield* getActingUser();

        yield* mailer.sendWorkspaceInvitation({
          email: invitation.email,
          workspace,
          inviterName: inviter.fullName,
          invitationId: invitation.id,
        });
      });

      return WorkspaceInvitationManagementOperations.of({
        "workspace-invitation/SendWorkspaceInvitation":
          makeWorkspaceActionOperation(
            actionCommands.SendWorkspaceInvitationCommand,
            workspaceActor,
            {
              apply: Effect.fnUntraced(function* (command, { afterCommit }) {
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

                yield* afterCommit(sendInvitationEmail(invitation));

                return invitation;
              }),
            }
          ),
        "workspace-invitation/ResendWorkspaceInvitation":
          makeWorkspaceActionOperation(
            actionCommands.ResendWorkspaceInvitationCommand,
            workspaceActor,
            {
              apply: Effect.fnUntraced(function* (
                { workspaceInvitationId },
                { afterCommit }
              ) {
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

                yield* afterCommit(sendInvitationEmail(invitation));

                return invitation;
              }),
            }
          ),
        "workspace-invitation/RevokeWorkspaceInvitation":
          makeWorkspaceActionOperation(
            actionCommands.RevokeWorkspaceInvitationCommand,
            workspaceActor,
            {
              apply: Effect.fnUntraced(function* ({ workspaceInvitationId }) {
                const invitation = yield* workspaceInvitationRepository.getById(
                  workspaceInvitationId
                );

                const pendingInvitation =
                  yield* requirePendingWorkspaceInvitation(invitation);

                return yield* workspaceInvitationRepository.update(
                  markWorkspaceInvitationRevoked(pendingInvitation)
                );
              }),
            }
          ),
      });
    })
  );
}
