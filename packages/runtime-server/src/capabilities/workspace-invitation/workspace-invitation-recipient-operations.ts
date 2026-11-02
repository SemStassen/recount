import type { WorkspaceNotFoundError } from "@recount/domain/workspace";
import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import type { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import {
  WorkspaceInvitation,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
} from "@recount/domain/workspace-invitation";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member";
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
              return yield* AuthorizationError.make();
            }

            const invitation =
              yield* workspaceInvitationRecipientRepository.getById(id);

            if (userActor.email !== invitation.email) {
              return yield* AuthorizationError.make();
            }

            const workspace = yield* workspaceLookupRepository.getById(
              invitation.workspaceId
            );

            const existingMember =
              yield* workspaceMemberLookupRepository.findByUser({
                workspaceId: invitation.workspaceId,
                userId: userActor.userId,
              });

            if (
              invitation.status === "accepted" &&
              Option.isSome(existingMember)
            ) {
              return {
                workspaceId: invitation.workspaceId,
                workspaceSlug: workspace.slug,
              };
            }

            const now = yield* DateTime.now;

            if (invitation.status !== "pending") {
              return yield* WorkspaceInvitationNotPendingError.make({
                invitationId: id,
                status: invitation.status,
              });
            }

            if (DateTime.isLessThanOrEqualTo(invitation.expiresAt, now)) {
              return yield* WorkspaceInvitationExpiredError.make({
                invitationId: id,
              });
            }

            if (Option.isNone(existingMember)) {
              yield* workspaceMemberCreationOperations.create({
                workspaceId: invitation.workspaceId,
                userId: userActor.userId,
                fullName: userActor.fullName,
                role: "member",
              });
            }

            const acceptedInvitation =
              yield* workspaceInvitationRecipientRepository.update(
                WorkspaceInvitation.make({
                  ...invitation,
                  status: "accepted",
                })
              );

            return {
              workspaceId: acceptedInvitation.workspaceId,
              workspaceSlug: workspace.slug,
            };
          },
          transaction.run
        ),
      });
    })
  );
}
