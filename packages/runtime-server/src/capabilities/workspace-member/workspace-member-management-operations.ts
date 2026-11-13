import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import {
  canRemoveWorkspaceMember,
  deactivateWorkspaceMember,
  requireWorkspaceKeepsOwner,
  WorkspaceMember,
  WorkspaceMemberLookupRepository,
} from "@recount/domain/workspace-member";
import type { ActiveWorkspaceMember } from "@recount/domain/workspace-member";
import { WorkspaceMemberRepository } from "@recount/domain/workspace-member/ports";
import {
  AuthorizationError,
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Array, Context, Effect, Layer, Option } from "effect";

import {
  LeaveWorkspaceCommand,
  RemoveWorkspaceMemberCommand,
} from "./commands.ts";

interface WorkspaceMemberManagementOperationsShape {
  readonly leave: CommandOperation<typeof LeaveWorkspaceCommand, void>;
  readonly remove: CommandOperation<typeof RemoveWorkspaceMemberCommand, void>;
}

/** Removing a Member keeps the Member and its history and takes away its access. */
export class WorkspaceMemberManagementOperations extends Context.Service<
  WorkspaceMemberManagementOperations,
  WorkspaceMemberManagementOperationsShape
>()(
  "@recount/runtime-server/workspace-member/WorkspaceMemberManagementOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceMemberManagementOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const transaction = yield* Transaction;
      const mailer = yield* Mailer;

      const withTransaction = transaction.withTransaction(
        workspaceActor.workspaceId
      );

      // The actor was resolved before the transaction, so its row read inside decides.
      const findActor = (
        activeWorkspaceMembers: ReadonlyArray<ActiveWorkspaceMember>
      ) =>
        Array.findFirst(
          activeWorkspaceMembers,
          ({ id }) => id === workspaceActor.workspaceMemberId
        );

      return WorkspaceMemberManagementOperations.of({
        leave: makeCommandOperation(
          LeaveWorkspaceCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.leave")(function* () {
            const activeWorkspaceMembers =
              yield* workspaceMemberRepository.listActive;

            const actor = findActor(activeWorkspaceMembers);

            // Already left, for example in another tab.
            if (Option.isNone(actor)) {
              return;
            }

            yield* requireWorkspaceKeepsOwner({
              workspaceMember: actor.value,
              activeWorkspaceMembers,
            });

            yield* workspaceMemberRepository.update(
              deactivateWorkspaceMember(actor.value)
            );
          }, withTransaction)
        ),
        remove: makeCommandOperation(
          RemoveWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.remove")(function* ({
            input: { workspaceMemberId },
          }) {
            const removalEmail = yield* withTransaction(
              Effect.gen(function* () {
                const activeWorkspaceMembers =
                  yield* workspaceMemberRepository.listActive;

                const actor = findActor(activeWorkspaceMembers);

                const workspaceMember =
                  yield* workspaceMemberRepository.getById(workspaceMemberId);

                if (!WorkspaceMember.guards.active(workspaceMember)) {
                  return Option.none();
                }

                // Not the actor's own Member: an Owner who removes another Owner is a second
                // Owner, so only leaving can take the last one.
                if (
                  Option.isNone(actor) ||
                  actor.value.id === workspaceMember.id ||
                  !canRemoveWorkspaceMember(
                    actor.value.role,
                    workspaceMember.role
                  )
                ) {
                  return yield* new AuthorizationError();
                }

                yield* workspaceMemberRepository.update(
                  deactivateWorkspaceMember(workspaceMember)
                );

                const email =
                  yield* workspaceMemberLookupRepository.findUserEmail({
                    workspaceId: workspaceActor.workspaceId,
                    workspaceMemberId,
                  });

                const workspace = yield* workspaceLookupRepository
                  .getById(workspaceActor.workspaceId)
                  .pipe(
                    Effect.catchTag(
                      "workspace/WorkspaceNotFoundError",
                      Effect.die
                    )
                  );

                return Option.map(email, (address) => ({
                  email: address,
                  workspace,
                }));
              })
            );

            if (Option.isNone(removalEmail)) {
              return;
            }

            // Delivery is best-effort until durable email delivery is introduced.
            yield* mailer
              .sendWorkspaceMemberRemoved(removalEmail.value)
              .pipe(
                Effect.catchCause((cause) =>
                  Effect.logError(
                    "Workspace member removal delivery failed",
                    cause
                  )
                )
              );
          })
        ),
      });
    })
  );
}
