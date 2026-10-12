import type {
  RepositoryError,
  TransactionError,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { AuthorizationError, UserActor, Transaction } from "@recount/kernel";
import type { WorkspaceNotFoundError } from "@recount/modules/workspace";
import { WorkspaceLookupRepository } from "@recount/modules/workspace";
import type { WorkspaceInvitationNotFoundError } from "@recount/modules/workspace-invitation";
import {
  WorkspaceInvitation,
  isWorkspaceInvitationExpired,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
} from "@recount/modules/workspace-invitation";
import { WorkspaceMemberLookupRepository } from "@recount/modules/workspace-member";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { WorkspaceMemberCreationOperations } from "#modules/workspace-member";

import { WorkspaceInvitationRecipientRepository } from "./workspace-invitation-recipient-repository.ts";

interface WorkspaceInvitationRecipientOperationsShape {
  readonly accept: (
    id: WorkspaceInvitationId
  ) => Effect.Effect<
    { readonly workspaceId: WorkspaceId; readonly workspaceSlug: string },
    | AuthorizationError
    | WorkspaceNotFoundError
    | WorkspaceInvitationNotFoundError
    | WorkspaceInvitationNotPendingError
    | WorkspaceInvitationExpiredError
    | RepositoryError.Unexpected
    | TransactionError
  >;
}

export class WorkspaceInvitationRecipientOperations extends Context.Service<
  WorkspaceInvitationRecipientOperations,
  WorkspaceInvitationRecipientOperationsShape
>()("@recount/runtime-server/WorkspaceInvitationRecipientOperations") {
  static readonly layer = Layer.effect(
    WorkspaceInvitationRecipientOperations,
    Effect.gen(function* () {
      const actor = yield* UserActor;

      const workspaceInvitationRecipientRepo =
        yield* WorkspaceInvitationRecipientRepository;

      const workspaceMemberCreationOperations =
        yield* WorkspaceMemberCreationOperations;

      const workspaceMemberLookup = yield* WorkspaceMemberLookupRepository;
      const workspaceLookup = yield* WorkspaceLookupRepository;
      const transaction = yield* Transaction;

      return WorkspaceInvitationRecipientOperations.of({
        accept: Effect.fn("WorkspaceInvitationRecipientOperations.accept")(
          function* (id: WorkspaceInvitationId) {
            return yield* transaction.run(
              Effect.gen(function* () {
                if (!actor.emailVerified) {
                  return yield* new AuthorizationError();
                }

                const invitation =
                  yield* workspaceInvitationRecipientRepo.getById(id);

                if (actor.email !== invitation.email) {
                  return yield* new AuthorizationError();
                }

                const workspace = yield* workspaceLookup.getById(
                  invitation.workspaceId
                );

                const existingMember = yield* workspaceMemberLookup.findByUser({
                  workspaceId: invitation.workspaceId,
                  userId: actor.userId,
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
                  return yield* new WorkspaceInvitationNotPendingError({
                    invitationId: id,
                    status: invitation.status,
                  });
                }

                if (isWorkspaceInvitationExpired(invitation, now)) {
                  return yield* new WorkspaceInvitationExpiredError({
                    invitationId: id,
                  });
                }

                if (Option.isNone(existingMember)) {
                  yield* workspaceMemberCreationOperations.create({
                    workspaceId: invitation.workspaceId,
                    userId: actor.userId,
                    fullName: actor.fullName,
                    role: "member",
                  });
                }

                const acceptedInvitation =
                  yield* workspaceInvitationRecipientRepo.update(
                    WorkspaceInvitation.make({
                      ...invitation,
                      status: "accepted",
                    })
                  );

                return {
                  workspaceId: acceptedInvitation.workspaceId,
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
