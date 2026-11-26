import { makeWorkspaceSyncOperation, WorkspaceActor } from "@recount/kernel";
import type { WorkspaceSyncOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ProjectLookupRepository } from "#project/operations";
import { WorkspaceMemberLookupRepository } from "#workspace-member/operations";

import { SpendRepository } from "./spend-repository.ts";
import { Spend, SpendTarget } from "./spend.ts";
import * as syncCommands from "./sync-commands.ts";

export class SpendOperations extends Context.Service<
  SpendOperations,
  WorkspaceSyncOperations<typeof syncCommands>
>()("@recount/domain/spend/SpendOperations") {
  static readonly layer = Layer.effect(
    SpendOperations,
    Effect.gen(function* () {
      const spendRepository = yield* SpendRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const workspaceActor = yield* WorkspaceActor;

      const checkSpendTarget = Effect.fnUntraced(function* (
        target: SpendTarget
      ) {
        yield* SpendTarget.match(target, {
          Project: ({ projectId }) =>
            projectLookupRepository.getById(projectId),
          WorkspaceMember: ({ workspaceMemberId }) =>
            workspaceMemberLookupRepository.getById(workspaceMemberId),
        });
      });

      return SpendOperations.of({
        "spend/CreateSpend": makeWorkspaceSyncOperation(
          syncCommands.CreateSpendCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ spendId, ...fields }) {
            yield* checkSpendTarget(fields.target);

            return yield* spendRepository.insert(
              Spend.make({ ...fields, id: spendId })
            );
          })
        ),
        "spend/UpdateSpend": makeWorkspaceSyncOperation(
          syncCommands.UpdateSpendCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ spendId, patch }) {
            const spend = yield* spendRepository.getById(spendId);

            if (patch.target !== undefined) {
              yield* checkSpendTarget(patch.target);
            }

            return yield* spendRepository.update(
              Spend.make({ ...spend, ...patch })
            );
          })
        ),
        "spend/DeleteSpend": makeWorkspaceSyncOperation(
          syncCommands.DeleteSpendCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ spendId }) {
            const spend = yield* spendRepository.getById(spendId);

            return yield* spendRepository.delete(spend);
          })
        ),
      });
    })
  );
}
