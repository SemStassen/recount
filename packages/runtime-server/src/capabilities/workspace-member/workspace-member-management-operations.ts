import type { ActiveWorkspaceMember } from "@recount/domain/workspace-member";
import {
  ChangeWorkspaceMemberRoleCommand,
  changeWorkspaceMemberRole,
  LeaveWorkspaceCommand,
  leaveWorkspace,
  SuspendWorkspaceMemberCommand,
  suspendWorkspaceMember,
  WorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { WorkspaceMemberRepository } from "@recount/domain/workspace-member/ports";
import { WorkspaceLookupRepository } from "@recount/domain/workspace/operations";
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Array, Context, Effect, Layer, Option } from "effect";

import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

interface WorkspaceMemberManagementOperationsShape {
  readonly changeRole: CommandOperation<
    typeof ChangeWorkspaceMemberRoleCommand,
    void,
    WorkspaceTransactionError
  >;
  readonly leave: CommandOperation<
    typeof LeaveWorkspaceCommand,
    void,
    WorkspaceTransactionError
  >;
  readonly suspend: CommandOperation<
    typeof SuspendWorkspaceMemberCommand,
    void,
    WorkspaceTransactionError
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
      const workspaceTransaction = yield* WorkspaceTransaction;
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const mailer = yield* Mailer;

      const findActor = (
        activeWorkspaceMembers: ReadonlyArray<ActiveWorkspaceMember>
      ) =>
        Option.match(
          Array.findFirst(
            activeWorkspaceMembers,
            ({ id }) => id === workspaceActor.workspaceMemberId
          ),
          {
            onNone: () =>
              Effect.die(
                new Error(
                  "Verified active WorkspaceActor missing from listActive."
                )
              ),
            onSome: Effect.succeed,
          }
        );

      return WorkspaceMemberManagementOperations.of({
        changeRole: makeCommandOperation(
          ChangeWorkspaceMemberRoleCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.changeRole")(
            function* ({ workspaceMemberId, role }) {
              const activeWorkspaceMembers =
                yield* workspaceMemberRepository.listActive;

              const actor = yield* findActor(activeWorkspaceMembers);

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
            workspaceTransaction.withTransaction
          )
        ),
        leave: makeCommandOperation(
          LeaveWorkspaceCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.leave")(function* () {
            const activeWorkspaceMembers =
              yield* workspaceMemberRepository.listActive;

            const actor = yield* findActor(activeWorkspaceMembers);

            const inactiveWorkspaceMember = yield* leaveWorkspace({
              workspaceMember: actor,
              activeWorkspaceMembers,
            });

            yield* workspaceMemberRepository.update(inactiveWorkspaceMember);
          }, workspaceTransaction.withTransaction)
        ),
        suspend: makeCommandOperation(
          SuspendWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.suspend")(function* ({
            workspaceMemberId,
          }) {
            const suspensionNotice =
              yield* workspaceTransaction.withTransaction(
                Effect.gen(function* () {
                  const workspaceMember =
                    yield* workspaceMemberRepository.getById(workspaceMemberId);

                  if (!WorkspaceMember.isAnyOf(["active"])(workspaceMember)) {
                    return Option.none();
                  }

                  const inactiveWorkspaceMember = yield* suspendWorkspaceMember(
                    {
                      id: workspaceActor.workspaceMemberId,
                      role: workspaceActor.role,
                    },
                    workspaceMember
                  );

                  yield* workspaceMemberRepository.update(
                    inactiveWorkspaceMember
                  );

                  const maybeEmail =
                    yield* workspaceMemberLookupRepository.findUserEmail(
                      workspaceMemberId
                    );

                  if (Option.isNone(maybeEmail)) {
                    return Option.none();
                  }

                  const workspace = yield* workspaceLookupRepository
                    .getById(workspaceActor.workspaceId)
                    .pipe(
                      Effect.catchTag(
                        "workspace/WorkspaceNotFoundError",
                        Effect.die
                      )
                    );

                  return Option.some({
                    email: maybeEmail.value,
                    workspace,
                  });
                })
              );

            if (Option.isNone(suspensionNotice)) {
              return;
            }

            yield* mailer
              .sendWorkspaceMemberSuspended(suspensionNotice.value)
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
