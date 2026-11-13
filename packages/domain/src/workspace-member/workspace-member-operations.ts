import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import {
  RemoveWorkspaceMemberCommand,
  UpdateSelfWorkspaceMemberCommand,
} from "./commands.ts";
import { WorkspaceMemberRepository } from "./workspace-member-repository.ts";
import type { InactiveWorkspaceMember } from "./workspace-member.ts";
import {
  ActiveWorkspaceMember,
  deactivateWorkspaceMember,
  requireCanRemoveWorkspaceMember,
  WorkspaceMember,
} from "./workspace-member.ts";

interface WorkspaceMemberOperationsShape {
  readonly updateSelf: CommandOperation<
    typeof UpdateSelfWorkspaceMemberCommand,
    ActiveWorkspaceMember
  >;
  readonly remove: CommandOperation<
    typeof RemoveWorkspaceMemberCommand,
    InactiveWorkspaceMember
  >;
}

export class WorkspaceMemberOperations extends Context.Service<
  WorkspaceMemberOperations,
  WorkspaceMemberOperationsShape
>()("@recount/domain/workspace-member/WorkspaceMemberOperations") {
  static readonly layer = Layer.effect(
    WorkspaceMemberOperations,
    Effect.gen(function* () {
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const workspaceActor = yield* WorkspaceActor;

      return WorkspaceMemberOperations.of({
        updateSelf: makeCommandOperation(
          UpdateSelfWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberOperations.updateSelf")(function* ({
            input: { patch },
          }) {
            const updatedWorkspaceMember = ActiveWorkspaceMember.make({
              ...(yield* workspaceMemberRepository.getActingWorkspaceMember),
              ...patch,
            });

            yield* workspaceMemberRepository.update(updatedWorkspaceMember);

            return updatedWorkspaceMember;
          })
        ),
        remove: makeCommandOperation(
          RemoveWorkspaceMemberCommand,
          workspaceActor,
          Effect.fn("WorkspaceMemberOperations.remove")(function* ({
            input: { workspaceMemberId },
          }) {
            const workspaceMember =
              yield* workspaceMemberRepository.getById(workspaceMemberId);

            if (!WorkspaceMember.guards.active(workspaceMember)) {
              return workspaceMember;
            }

            yield* requireCanRemoveWorkspaceMember({
              actor: workspaceActor,
              workspaceMember,
              activeWorkspaceMembers:
                yield* workspaceMemberRepository.listActive,
            });

            const inactiveWorkspaceMember =
              deactivateWorkspaceMember(workspaceMember);

            yield* workspaceMemberRepository.update(inactiveWorkspaceMember);

            return inactiveWorkspaceMember;
          })
        ),
      });
    })
  );
}
