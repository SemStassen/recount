import type { WorkspaceNotFoundError } from "@recount/domain/workspace";
import type {
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
  AcceptWorkspaceInvitationCommand,
} from "@recount/domain/workspace-invitation";
import {
  markWorkspaceInvitationAccepted,
  requirePendingWorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
import { WorkspaceMember } from "@recount/domain/workspace-member";
import { SelfWorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { WorkspaceLookupRepository } from "@recount/domain/workspace/operations";
import type { Slug, WorkspaceBusyError, WorkspaceId } from "@recount/kernel";
import { AuthorizationError, UserActor, Transaction } from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { WorkspaceMemberCreationOperations } from "#capabilities/workspace-member";

import { WorkspaceInvitationRecipientRepository } from "./workspace-invitation-recipient-repository.ts";

interface WorkspaceInvitationRecipientOperationsShape {
  readonly accept: (
    command: AcceptWorkspaceInvitationCommand
  ) => Effect.Effect<
    { readonly workspaceId: WorkspaceId; readonly workspaceSlug: Slug },
    | AuthorizationError
    | WorkspaceNotFoundError
    | WorkspaceInvitationNotFoundError
    | WorkspaceInvitationNotPendingError
    | WorkspaceInvitationExpiredError
    | WorkspaceBusyError
  >;
}

export class WorkspaceInvitationRecipientOperations extends Context.Service<
  WorkspaceInvitationRecipientOperations,
  WorkspaceInvitationRecipientOperationsShape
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
        accept: Effect.fn("WorkspaceInvitationRecipientOperations.accept")(
          function* ({ workspaceInvitationId }) {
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
          }
        ),
      });
    })
  );
}
