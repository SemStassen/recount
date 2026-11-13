import {
  canRemoveWorkspaceMember,
  deactivateWorkspaceMember,
  requireWorkspaceKeepsOwner,
  WorkspaceMember,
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
      const transaction = yield* Transaction;

      const withTransaction = transaction.withTransaction(
        workspaceActor.workspaceId
      );

      const deactivate = Effect.fnUntraced(function* (
        workspaceMember: ActiveWorkspaceMember,
        activeWorkspaceMembers: ReadonlyArray<ActiveWorkspaceMember>
      ) {
        yield* requireWorkspaceKeepsOwner({
          workspaceMember,
          activeWorkspaceMembers,
        });

        yield* workspaceMemberRepository.update(
          deactivateWorkspaceMember(workspaceMember)
        );
      });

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

            yield* deactivate(actor.value, activeWorkspaceMembers);
          }, withTransaction)
        ),
        remove: makeCommandOperation(
          RemoveWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberManagementOperations.remove")(function* ({
            input: { workspaceMemberId },
          }) {
            const activeWorkspaceMembers =
              yield* workspaceMemberRepository.listActive;

            const actor = findActor(activeWorkspaceMembers);

            const workspaceMember =
              yield* workspaceMemberRepository.getById(workspaceMemberId);

            if (!WorkspaceMember.guards.active(workspaceMember)) {
              return yield* Effect.void;
            }

            if (
              Option.isNone(actor) ||
              !canRemoveWorkspaceMember(actor.value.role, workspaceMember.role)
            ) {
              return yield* new AuthorizationError();
            }

            return yield* deactivate(workspaceMember, activeWorkspaceMembers);
          }, withTransaction)
        ),
      });
    })
  );
}
