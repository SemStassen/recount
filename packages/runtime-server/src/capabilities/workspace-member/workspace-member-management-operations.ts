import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import {
  changeWorkspaceMemberRole,
  leaveWorkspace,
  suspendWorkspaceMember,
  WorkspaceMember,
  WorkspaceMemberLookupRepository,
  WorkspaceMemberNotFoundError,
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
  ChangeWorkspaceMemberRoleCommand,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
} from "./commands.ts";

interface WorkspaceMemberManagementOperationsShape {
  readonly changeRole: CommandOperation<
    typeof ChangeWorkspaceMemberRoleCommand,
    void
  >;
  readonly leave: CommandOperation<typeof LeaveWorkspaceCommand, void>;
  readonly suspend: CommandOperation<
    typeof SuspendWorkspaceMemberCommand,
    void
  >;
}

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
        changeRole: makeCommandOperation(
          ChangeWorkspaceMemberRoleCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.changeRole")(
            function* ({ input: { workspaceMemberId, role } }) {
              const activeWorkspaceMembers =
                yield* workspaceMemberRepository.listActive;

              const actor = yield* findActor(activeWorkspaceMembers).pipe(
                Effect.fromOption,
                Effect.mapError(() => new AuthorizationError())
              );

              const workspaceMember = yield* Array.findFirst(
                activeWorkspaceMembers,
                ({ id }) => id === workspaceMemberId
              ).pipe(
                Effect.fromOption,
                Effect.mapError(
                  () => new WorkspaceMemberNotFoundError({ workspaceMemberId })
                )
              );

              const changedWorkspaceMember = yield* changeWorkspaceMemberRole({
                actor,
                workspaceMember,
                role,
                activeWorkspaceMembers,
              });

              yield* workspaceMemberRepository.update(changedWorkspaceMember);
            },
            withTransaction
          )
        ),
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

            const inactiveWorkspaceMember = yield* leaveWorkspace({
              workspaceMember: actor.value,
              activeWorkspaceMembers,
            });

            yield* workspaceMemberRepository.update(inactiveWorkspaceMember);
          }, withTransaction)
        ),
        suspend: makeCommandOperation(
          SuspendWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.suspend")(function* ({
            input: { workspaceMemberId },
          }) {
            const suspensionEmail = yield* withTransaction(
              Effect.gen(function* () {
                const activeWorkspaceMembers =
                  yield* workspaceMemberRepository.listActive;

                const actor = findActor(activeWorkspaceMembers);

                const workspaceMember =
                  yield* workspaceMemberRepository.getById(workspaceMemberId);

                if (!WorkspaceMember.guards.active(workspaceMember)) {
                  return Option.none();
                }

                if (Option.isNone(actor)) {
                  return yield* new AuthorizationError();
                }

                const inactiveWorkspaceMember = yield* suspendWorkspaceMember(
                  actor.value,
                  workspaceMember
                );

                yield* workspaceMemberRepository.update(
                  inactiveWorkspaceMember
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

            if (Option.isNone(suspensionEmail)) {
              return;
            }

            // Delivery is best-effort until durable email delivery is introduced.
            yield* mailer
              .sendWorkspaceMemberSuspended(suspensionEmail.value)
              .pipe(
                Effect.catchCause((cause) =>
                  Effect.logError(
                    "Workspace member suspension delivery failed",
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
