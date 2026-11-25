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
import {
  makeCommandOperation,
  WorkspaceAccessDeniedError,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation, WorkspaceBusyError } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Array, Context, Effect, Layer, Option } from "effect";

import { WorkspaceTransaction } from "#sync";

interface WorkspaceMemberManagementOperationsShape {
  readonly changeRole: CommandOperation<
    typeof ChangeWorkspaceMemberRoleCommand,
    void,
    WorkspaceAccessDeniedError | WorkspaceBusyError
  >;
  readonly leave: CommandOperation<
    typeof LeaveWorkspaceCommand,
    void,
    WorkspaceAccessDeniedError | WorkspaceBusyError
  >;
  readonly suspend: CommandOperation<
    typeof SuspendWorkspaceMemberCommand,
    void,
    WorkspaceAccessDeniedError | WorkspaceBusyError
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
        Array.findFirst(
          activeWorkspaceMembers,
          ({ id }) => id === workspaceActor.workspaceMemberId
        ).pipe(
          Effect.fromOption(
            () =>
              new WorkspaceAccessDeniedError({
                workspaceId: workspaceActor.workspaceId,
              })
          )
        );

      return WorkspaceMemberManagementOperations.of({
        changeRole: makeCommandOperation(
          ChangeWorkspaceMemberRoleCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.changeRole")(
            function* ({ workspaceMemberId, role }) {
              yield* workspaceTransaction.run(
                ChangeWorkspaceMemberRoleCommand,
                Effect.gen(function* () {
                  const activeWorkspaceMembers =
                    yield* workspaceMemberRepository.listActive;

                  const actor = yield* findActor(activeWorkspaceMembers);

                  const workspaceMember = yield* Array.findFirst(
                    activeWorkspaceMembers,
                    ({ id }) => id === workspaceMemberId
                  ).pipe(
                    Effect.fromOption,
                    Effect.mapError(
                      () =>
                        new WorkspaceMemberNotFoundError({ workspaceMemberId })
                    )
                  );

                  const changedWorkspaceMember =
                    yield* changeWorkspaceMemberRole({
                      actor,
                      workspaceMember,
                      role,
                      activeWorkspaceMembers,
                    });

                  yield* workspaceMemberRepository.update(
                    changedWorkspaceMember
                  );
                })
              );
            }
          )
        ),
        leave: makeCommandOperation(
          LeaveWorkspaceCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.leave")(function* () {
            yield* workspaceTransaction.run(
              LeaveWorkspaceCommand,
              Effect.gen(function* () {
                const activeWorkspaceMembers =
                  yield* workspaceMemberRepository.listActive;

                const actor = yield* findActor(activeWorkspaceMembers);

                const inactiveWorkspaceMember = yield* leaveWorkspace({
                  workspaceMember: actor,
                  activeWorkspaceMembers,
                });

                yield* workspaceMemberRepository.update(
                  inactiveWorkspaceMember
                );
              })
            );
          })
        ),
        suspend: makeCommandOperation(
          SuspendWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.suspend")(function* ({
            workspaceMemberId,
          }) {
            const suspendedEmail = yield* workspaceTransaction.run(
              SuspendWorkspaceMemberCommand,
              Effect.gen(function* () {
                const activeWorkspaceMembers =
                  yield* workspaceMemberRepository.listActive;

                const actor = yield* findActor(activeWorkspaceMembers);

                const workspaceMember =
                  yield* workspaceMemberRepository.getById(workspaceMemberId);

                if (!WorkspaceMember.isAnyOf(["active"])(workspaceMember)) {
                  return Option.none();
                }

                const inactiveWorkspaceMember = yield* suspendWorkspaceMember(
                  actor,
                  workspaceMember
                );

                yield* workspaceMemberRepository.update(
                  inactiveWorkspaceMember
                );

                return yield* workspaceMemberLookupRepository.findUserEmail(
                  workspaceMemberId
                );
              })
            );

            if (Option.isNone(suspendedEmail)) {
              return;
            }

            const workspace = yield* workspaceLookupRepository
              .getById(workspaceActor.workspaceId)
              .pipe(
                Effect.catchTag("workspace/WorkspaceNotFoundError", Effect.die)
              );

            yield* mailer
              .sendWorkspaceMemberSuspended({
                email: suspendedEmail.value,
                workspace,
              })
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
