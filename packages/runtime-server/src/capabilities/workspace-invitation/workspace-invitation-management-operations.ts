import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import {
  WorkspaceInvitation,
  WorkspaceInvitationAlreadyMemberError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member";
import {
  makeCommandOperation,
  Transaction,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import {
  InviteWorkspaceMemberCommand,
  RevokeWorkspaceInvitationCommand,
} from "./commands.ts";
import { WorkspaceInvitationRepository } from "./workspace-invitation-repository.ts";

interface WorkspaceInvitationManagementOperationsShape {
  readonly invite: CommandOperation<
    typeof InviteWorkspaceMemberCommand,
    WorkspaceInvitation
  >;
  readonly revoke: CommandOperation<
    typeof RevokeWorkspaceInvitationCommand,
    void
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
      const userActor = yield* UserActor;

      const workspaceInvitationRepository =
        yield* WorkspaceInvitationRepository;

      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const transaction = yield* Transaction;
      const mailer = yield* Mailer;

      return WorkspaceInvitationManagementOperations.of({
        invite: makeCommandOperation(
          InviteWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceInvitationManagementOperations.invite")(
            function* ({ input }) {
              const { invitation, workspace } = yield* transaction.run(
                Effect.gen(function* () {
                  const targetWorkspace = yield* workspaceLookupRepository
                    .getById(workspaceActor.workspaceId)
                    .pipe(
                      Effect.catchTag(
                        "workspace/WorkspaceNotFoundError",
                        Effect.die
                      )
                    );

                  const member =
                    yield* workspaceMemberLookupRepository.findByEmail({
                      workspaceId: workspaceActor.workspaceId,
                      email: input.email,
                    });

                  if (Option.isSome(member)) {
                    return yield* new WorkspaceInvitationAlreadyMemberError();
                  }

                  const pendingInvitations =
                    yield* workspaceInvitationRepository.listPending({
                      email: input.email,
                    });

                  yield* Effect.forEach(
                    pendingInvitations,
                    (pendingInvitation) =>
                      workspaceInvitationRepository.update(
                        WorkspaceInvitation.make({
                          ...pendingInvitation,
                          status: "revoked",
                        })
                      ),
                    { concurrency: 1, discard: true }
                  );

                  const now = yield* DateTime.now;

                  const freshInvitation = WorkspaceInvitation.make({
                    id: input.id,
                    workspaceId: workspaceActor.workspaceId,
                    email: input.email,
                    status: "pending",
                    expiresAt: DateTime.add(now, { days: 7 }),
                  });

                  const persistedInvitation =
                    yield* workspaceInvitationRepository.insert(
                      freshInvitation
                    );

                  return {
                    invitation: persistedInvitation,
                    workspace: targetWorkspace,
                  };
                })
              );

              // Delivery is best-effort until durable email delivery is introduced.
              yield* mailer
                .sendWorkspaceInvitation({
                  email: invitation.email,
                  workspace,
                  inviterName: userActor.fullName,
                  invitationId: invitation.id,
                })
                .pipe(
                  Effect.catchCause((cause) =>
                    Effect.logError(
                      "Workspace invitation delivery failed",
                      cause
                    )
                  )
                );

              return invitation;
            }
          )
        ),
        revoke: makeCommandOperation(
          RevokeWorkspaceInvitationCommand,
          workspaceActor,
          Effect.fn("WorkspaceInvitationManagementOperations.revoke")(
            function* ({ input: { id } }) {
              yield* transaction.run(
                Effect.gen(function* () {
                  const invitation =
                    yield* workspaceInvitationRepository.getById(id);

                  if (invitation.status !== "pending") {
                    return yield* new WorkspaceInvitationNotPendingError({
                      invitationId: id,
                      status: invitation.status,
                    });
                  }

                  return yield* workspaceInvitationRepository.update(
                    WorkspaceInvitation.make({
                      ...invitation,
                      status: "revoked",
                    })
                  );
                })
              );
            }
          )
        ),
      });
    })
  );
}
