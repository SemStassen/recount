import { makeWorkspaceSyncOperation } from "@recount/kernel";
import type { WorkspaceSyncOperationsOf } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import * as syncCommands from "./sync-commands.ts";
import { WorkspaceMemberRepository } from "./workspace-member-repository.ts";
import { ActiveWorkspaceMember } from "./workspace-member.ts";

export class WorkspaceMemberSyncOperations extends Context.Service<
  WorkspaceMemberSyncOperations,
  WorkspaceSyncOperationsOf<typeof syncCommands>
>()("@recount/domain/workspace-member/WorkspaceMemberSyncOperations") {
  static readonly layer = Layer.effect(
    WorkspaceMemberSyncOperations,
    Effect.gen(function* () {
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;

      return WorkspaceMemberSyncOperations.of({
        "workspace-member/UpdateSelfWorkspaceMember":
          yield* makeWorkspaceSyncOperation(
            syncCommands.UpdateSelfWorkspaceMemberCommand,
            function* ({ patch }) {
              const activeWorkspaceMember =
                yield* workspaceMemberRepository.getSelf;

              return yield* workspaceMemberRepository.update(
                ActiveWorkspaceMember.make({
                  ...activeWorkspaceMember,
                  ...patch,
                })
              );
            }
          ),
      });
    })
  );
}
