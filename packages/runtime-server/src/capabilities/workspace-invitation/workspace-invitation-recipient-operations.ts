import { DatabaseScope, withDatabaseScope } from "@recount/db";
import type { WorkspaceNotFoundError } from "@recount/domain/workspace";
import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import type { WorkspaceInvitationNotFoundError } from "@recount/domain/workspace-invitation";
import {
  WorkspaceInvitation,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
  workspaceInvitationStatusAt,
} from "@recount/domain/workspace-invitation";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member";
import type { WorkspaceId, WorkspaceInvitationId } from "@recount/kernel";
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

      const acceptInWorkspace = Effect.fnUntraced(function* (
        id: WorkspaceInvitationId
      ) {
        const invitation =
          yield* workspaceInvitationRecipientRepository.getById(id);

        if (userActor.email !== invitation.email) {
          return yield* new AuthorizationError();
        }

        const workspace = yield* workspaceLookupRepository.getById(
          invitation.workspaceId
        );

        const existingMember =
          yield* workspaceMemberLookupRepository.findByUser({
            workspaceId: invitation.workspaceId,
            userId: userActor.userId,
          });

        const now = yield* DateTime.now;
        const status = workspaceInvitationStatusAt(invitation, now);

        if (status === "accepted" && Option.isSome(existingMember)) {
          return {
            workspaceId: invitation.workspaceId,
            workspaceSlug: workspace.slug,
          };
        }

        if (status === "expired") {
          return yield* new WorkspaceInvitationExpiredError({
            invitationId: id,
          });
        }

        if (status !== "pending") {
          return yield* new WorkspaceInvitationNotPendingError({
            invitationId: id,
            status,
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
      });

      return WorkspaceInvitationRecipientOperations.of({
        accept: Effect.fn("WorkspaceInvitationRecipientOperations.accept")(
          function* ({ id }) {
            if (!userActor.emailVerified) {
              return yield* new AuthorizationError();
            }

            const workspaceId =
              yield* workspaceInvitationRecipientRepository.getWorkspaceId(id);

            return yield* acceptInWorkspace(id).pipe(
              transaction.run,
              withDatabaseScope(
                DatabaseScope.cases.Workspace.make({ workspaceId })
              )
            );
          }
        ),
      });
    })
  );
}
