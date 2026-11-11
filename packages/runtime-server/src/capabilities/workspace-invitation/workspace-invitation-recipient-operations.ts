import type { WorkspaceNotFoundError } from "@recount/domain/workspace";
import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import type {
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
} from "@recount/domain/workspace-invitation";
import {
  markWorkspaceInvitationAccepted,
  requirePendingWorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
import {
  WorkspaceMember,
  WorkspaceMemberLookupRepository,
} from "@recount/domain/workspace-member";
import type { WorkspaceId } from "@recount/kernel";
import { AuthorizationError, UserActor, Transaction } from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { WorkspaceMemberCreationOperations } from "#capabilities/workspace-member";

import type { AcceptWorkspaceInvitationCommand } from "./commands.ts";
import { WorkspaceInvitationRecipientRepository } from "./workspace-invitation-recipient-repository.ts";

interface WorkspaceInvitationRecipientOperationsShape {
  readonly accept: (
    command: AcceptWorkspaceInvitationCommand
  ) => Effect.Effect<
    { readonly workspaceId: WorkspaceId; readonly workspaceSlug: string },
    | AuthorizationError
    | WorkspaceNotFoundError
    | WorkspaceInvitationNotFoundError
    | WorkspaceInvitationNotPendingError
    | WorkspaceInvitationExpiredError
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

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const workspaceLookupRepository = yield* WorkspaceLookupRepository;
      const transaction = yield* Transaction;

      return WorkspaceInvitationRecipientOperations.of({
        accept: Effect.fn("WorkspaceInvitationRecipientOperations.accept")(
          function* ({ id }) {
            if (!userActor.emailVerified) {
              return yield* new AuthorizationError();
            }

            const invitation =
              yield* workspaceInvitationRecipientRepository.getById(id);

            if (userActor.email !== invitation.email) {
              return yield* new AuthorizationError();
            }

            const workspace = yield* workspaceLookupRepository.getById(
              invitation.workspaceId
            );

            const activeWorkspaceMember =
              yield* workspaceMemberLookupRepository.findByUser({
                workspaceId: invitation.workspaceId,
                userId: userActor.userId,
              });

            if (
              invitation.status === "accepted" &&
              Option.isSome(activeWorkspaceMember)
            ) {
              return {
                workspaceId: invitation.workspaceId,
                workspaceSlug: workspace.slug,
              };
            }

            const now = yield* DateTime.now;

            const pendingInvitation =
              yield* requirePendingWorkspaceInvitation(invitation);

            const acceptedInvitation = yield* markWorkspaceInvitationAccepted(
              pendingInvitation,
              now
            );

            yield* workspaceInvitationRecipientRepository.update(
              acceptedInvitation
            );

            if (Option.isNone(activeWorkspaceMember)) {
              // Locked: another invitation for the same Member may have claimed it since this one was sent.
              const invitedWorkspaceMember = yield* Effect.transposeOption(
                Option.map(
                  Option.fromNullishOr(invitation.importedWorkspaceMemberId),
                  (workspaceMemberId) =>
                    workspaceMemberLookupRepository.getById({
                      workspaceId: invitation.workspaceId,
                      workspaceMemberId,
                    })
                )
              );

              yield* Option.match(
                Option.filter(
                  invitedWorkspaceMember,
                  WorkspaceMember.guards.imported
                ),
                {
                  onNone: () =>
                    workspaceMemberCreationOperations.create({
                      workspaceId: invitation.workspaceId,
                      userId: userActor.userId,
                      fullName: userActor.fullName,
                      role: "member",
                    }),
                  onSome: (importedWorkspaceMember) =>
                    workspaceMemberCreationOperations.claimImported({
                      workspaceId: invitation.workspaceId,
                      importedWorkspaceMember,
                      userId: userActor.userId,
                      role: "member",
                    }),
                }
              );
            }

            return {
              workspaceId: invitation.workspaceId,
              workspaceSlug: workspace.slug,
            };
          },
          transaction.run
        ),
      });
    })
  );
}
