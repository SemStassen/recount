import {
  markWorkspaceInvitationAccepted,
  requirePendingWorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
import * as userCommands from "@recount/domain/workspace-invitation/user-commands";
import { WorkspaceMember } from "@recount/domain/workspace-member";
import { SelfWorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { WorkspaceLookupRepository } from "@recount/domain/workspace/operations";
import {
  AuthorizationError,
  makeUserCommandOperation,
  Transaction,
  UserActor,
} from "@recount/kernel";
import type { UserCommandOperations } from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { WorkspaceMemberCreationOperations } from "#capabilities/workspace-member";

import { WorkspaceInvitationRecipientRepository } from "./workspace-invitation-recipient-repository.ts";

export class WorkspaceInvitationRecipientOperations extends Context.Service<
  WorkspaceInvitationRecipientOperations,
  UserCommandOperations<typeof userCommands>
>()(
  "@recount/runtime-server/workspace-invitation/WorkspaceInvitationRecipientOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceInvitationRecipientOperations,
    Effect.gen(function* () {
      const userActor = yield* UserActor;

      const workspaceInvitationRecipientRepository =
        yield* WorkspaceInvitationRecipientRepository;

      const workspaceMemberCreationOperations =
        yield* WorkspaceMemberCreationOperations;

      const selfWorkspaceMemberLookupRepository =
        yield* SelfWorkspaceMemberLookupRepository;

      const workspaceLookupRepository = yield* WorkspaceLookupRepository;
      const transaction = yield* Transaction;

      return WorkspaceInvitationRecipientOperations.of({
        "workspace-invitation/AcceptWorkspaceInvitation":
          makeUserCommandOperation(
            userCommands.AcceptWorkspaceInvitationCommand,
            Effect.fnUntraced(function* ({ workspaceInvitationId }) {
              if (!userActor.emailVerified) {
                return yield* new AuthorizationError();
              }

              const storedInvitation =
                yield* workspaceInvitationRecipientRepository.getById(
                  workspaceInvitationId
                );

              // Authorize before acquiring the target Workspace's advisory lock.
              if (userActor.email !== storedInvitation.email) {
                return yield* new AuthorizationError();
              }

              return yield* transaction.withTransaction(
                storedInvitation.workspaceId
              )(
                Effect.gen(function* () {
                  const invitation =
                    yield* workspaceInvitationRecipientRepository.getById(
                      workspaceInvitationId
                    );

                  if (userActor.email !== invitation.email) {
                    return yield* new AuthorizationError();
                  }

                  const workspace = yield* workspaceLookupRepository.getById(
                    invitation.workspaceId
                  );

                  const workspaceMember =
                    yield* selfWorkspaceMemberLookupRepository.findByWorkspace(
                      invitation.workspaceId
                    );

                  const isActiveWorkspaceMember = Option.exists(
                    workspaceMember,
                    WorkspaceMember.isAnyOf(["active"])
                  );

                  if (
                    invitation.status === "accepted" &&
                    isActiveWorkspaceMember
                  ) {
                    return {
                      workspaceId: invitation.workspaceId,
                      workspaceSlug: workspace.slug,
                    };
                  }

                  const now = yield* DateTime.now;

                  const pendingInvitation =
                    yield* requirePendingWorkspaceInvitation(invitation);

                  const acceptedInvitation =
                    yield* markWorkspaceInvitationAccepted(
                      pendingInvitation,
                      now
                    );

                  yield* workspaceInvitationRecipientRepository.update(
                    acceptedInvitation
                  );

                  if (!isActiveWorkspaceMember) {
                    yield* workspaceMemberCreationOperations.admit({
                      workspaceId: invitation.workspaceId,
                      userId: userActor.userId,
                      fullName: userActor.fullName,
                      role: "member",
                      // An Inactive Workspace Member keeps its User, so the User's own Workspace Member wins over the recorded one.
                      inactiveWorkspaceMemberId: Option.match(workspaceMember, {
                        onNone: () => invitation.inactiveWorkspaceMemberId,
                        onSome: (ownWorkspaceMember) => ownWorkspaceMember.id,
                      }),
                    });
                  }

                  return {
                    workspaceId: invitation.workspaceId,
                    workspaceSlug: workspace.slug,
                  };
                })
              );
            })
          ),
      });
    })
  );
}
