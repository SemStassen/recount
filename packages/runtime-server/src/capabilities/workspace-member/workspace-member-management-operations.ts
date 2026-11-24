import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import {
  changeWorkspaceMemberRole,
  leaveWorkspace,
  suspendWorkspaceMember,
  WorkspaceMember,
  WorkspaceMemberLookupRepository,
  WorkspaceMemberNotFoundError,
  ChangeWorkspaceMemberRoleCommand,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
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

interface WorkspaceMemberManagementOperationsShape {
  readonly changeRole: CommandOperation<
    typeof ChangeWorkspaceMemberRoleCommand
  >;
  readonly leave: CommandOperation<typeof LeaveWorkspaceCommand>;
  readonly suspend: CommandOperation<typeof SuspendWorkspaceMemberCommand>;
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
            function* ({ workspaceMemberId, role }) {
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
            }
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
          })
        ),
        suspend: makeCommandOperation(
          SuspendWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.suspend")(function* ({
            workspaceMemberId,
          }) {
            const activeWorkspaceMembers =
              yield* workspaceMemberRepository.listActive;

            const workspaceMember =
              yield* workspaceMemberRepository.getById(workspaceMemberId);

            if (!WorkspaceMember.isAnyOf(["active"])(workspaceMember)) {
              return;
            }

            const actor = yield* findActor(activeWorkspaceMembers).pipe(
              Effect.fromOption,
              Effect.mapError(() => new AuthorizationError())
            );

            const inactiveWorkspaceMember = yield* suspendWorkspaceMember(
              actor,
              workspaceMember
            );

            yield* workspaceMemberRepository.update(inactiveWorkspaceMember);

            const email =
              yield* workspaceMemberLookupRepository.findUserEmail(
                workspaceMemberId
              );

            if (Option.isNone(email)) {
              return;
            }

            const workspace = yield* workspaceLookupRepository
              .getById(workspaceActor.workspaceId)
              .pipe(
                Effect.catchTag("workspace/WorkspaceNotFoundError", Effect.die)
              );

            // Best-effort until durable email delivery is introduced.
            yield* transaction.afterCommit(
              mailer
                .sendWorkspaceMemberSuspended({ email: email.value, workspace })
                .pipe(
                  Effect.catchCause((cause) =>
                    Effect.logError(
                      "Workspace member suspension delivery failed",
                      cause
                    )
                  )
                )
            );
          })
        ),
      });
    })
  );
}
