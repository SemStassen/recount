import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import {
  markWorkspaceInvitationRevoked,
  PendingWorkspaceInvitation,
  requirePendingWorkspaceInvitation,
  WorkspaceInvitationAlreadyMemberError,
  workspaceInvitationExpiresAt,
} from "@recount/domain/workspace-invitation";
import * as serverOnlyCommands from "@recount/domain/workspace-invitation/server-only-commands";
import {
  findWorkspaceMemberForEmail,
  WorkspaceMember,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { WorkspaceLookupRepository } from "@recount/domain/workspace/operations";
import { AfterCommit, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { makeGetActingUser } from "#capabilities/workspace-member";
import { makeWorkspaceServerOnlyOperation } from "#command/workspace-server-only-operation";
import type { WorkspaceServerOnlyOperationsOf } from "#command/workspace-server-only-operation";

import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

export class WorkspaceInvitationServerOnlyOperations extends Context.Service<
  WorkspaceInvitationServerOnlyOperations,
  WorkspaceServerOnlyOperationsOf<typeof serverOnlyCommands>
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationServerOnlyOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceInvitationServerOnlyOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

      const workspaceInvitationRepository =
        yield* WorkspaceInvitationRepository;

      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const mailer = yield* Mailer;

      const afterCommit = yield* AfterCommit;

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

      return WorkspaceInvitationServerOnlyOperations.of({
        "workspace-invitation/SendWorkspaceInvitation":
          yield* makeWorkspaceServerOnlyOperation(
            serverOnlyCommands.SendWorkspaceInvitationCommand,
            {
              *apply(command) {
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

                yield* afterCommit.run(sendInvitationEmail(invitation));

                return invitation;
              },
            }
          ),
        "workspace-invitation/ResendWorkspaceInvitation":
          yield* makeWorkspaceServerOnlyOperation(
            serverOnlyCommands.ResendWorkspaceInvitationCommand,
            {
              *apply({ workspaceInvitationId }) {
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

                yield* afterCommit.run(sendInvitationEmail(invitation));

                return invitation;
              },
            }
          ),
        "workspace-invitation/RevokeWorkspaceInvitation":
          yield* makeWorkspaceServerOnlyOperation(
            serverOnlyCommands.RevokeWorkspaceInvitationCommand,
            {
              *apply({ workspaceInvitationId }) {
                const invitation = yield* workspaceInvitationRepository.getById(
                  workspaceInvitationId
                );

                const pendingInvitation =
                  yield* requirePendingWorkspaceInvitation(invitation);

                return yield* workspaceInvitationRepository.update(
                  markWorkspaceInvitationRevoked(pendingInvitation)
                );
              },
            }
          ),
      });
    })
  );
}
