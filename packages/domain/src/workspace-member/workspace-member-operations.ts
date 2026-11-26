import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { UpdateSelfWorkspaceMemberCommand } from "./sync-commands.ts";
import { WorkspaceMemberRepository } from "./workspace-member-repository.ts";
import { ActiveWorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberOperationsShape {
  readonly updateSelf: CommandOperation<
    typeof UpdateSelfWorkspaceMemberCommand,
    ActiveWorkspaceMember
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
            patch,
          }) {
            const activeWorkspaceMember =
              yield* workspaceMemberRepository.getSelf;

            return yield* workspaceMemberRepository.update(
              ActiveWorkspaceMember.make({ ...activeWorkspaceMember, ...patch })
            );
          })
        ),
      });
    })
  );
}

export const workspaceMemberSyncCommandHandlers = (
  workspaceMemberOperations: WorkspaceMemberOperations["Service"]
) => ({
  "workspace-member/UpdateSelfWorkspaceMember":
    workspaceMemberOperations.updateSelf,
});
