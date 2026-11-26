import { makeWorkspaceSyncOperation, WorkspaceActor } from "@recount/kernel";
import type { WorkspaceSyncOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import * as syncCommands from "./sync-commands.ts";
import { WorkspaceMemberRepository } from "./workspace-member-repository.ts";
import { ActiveWorkspaceMember } from "./workspace-member.ts";

export class WorkspaceMemberOperations extends Context.Service<
  WorkspaceMemberOperations,
  WorkspaceSyncOperations<typeof syncCommands>
>()("@recount/domain/workspace-member/WorkspaceMemberOperations") {
  static readonly layer = Layer.effect(
    WorkspaceMemberOperations,
    Effect.gen(function* () {
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const workspaceActor = yield* WorkspaceActor;

      return WorkspaceMemberOperations.of({
        "workspace-member/UpdateSelfWorkspaceMember":
          makeWorkspaceSyncOperation(
            syncCommands.UpdateSelfWorkspaceMemberCommand,
            workspaceActor,
            Effect.fnUntraced(function* ({ patch }) {
              const activeWorkspaceMember =
                yield* workspaceMemberRepository.getSelf;

              return yield* workspaceMemberRepository.update(
                ActiveWorkspaceMember.make({
                  ...activeWorkspaceMember,
                  ...patch,
                })
              );
            })
          ),
      });
    })
  );
}
