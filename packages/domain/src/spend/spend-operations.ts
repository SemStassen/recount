import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ProjectLookupRepository } from "#project";
import { WorkspaceMemberLookupRepository } from "#workspace-member";

import {
  CreateSpendCommand,
  DeleteSpendCommand,
  UpdateSpendCommand,
} from "./commands.ts";
import { SpendRepository } from "./spend-repository.ts";
import { Spend, SpendTarget } from "./spend.ts";

interface SpendOperationsShape {
  readonly create: CommandOperation<typeof CreateSpendCommand, Spend>;
  readonly update: CommandOperation<typeof UpdateSpendCommand, Spend>;
  readonly delete: CommandOperation<typeof DeleteSpendCommand, void>;
}

export class SpendOperations extends Context.Service<
  SpendOperations,
  SpendOperationsShape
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
            workspaceMemberLookupRepository.getById({
              workspaceId: workspaceActor.workspaceId,
              workspaceMemberId,
            }),
        });
      });

      return SpendOperations.of({
        create: makeCommandOperation(
          CreateSpendCommand,
          workspaceActor,
          Effect.fn("SpendOperations.create")(function* ({ input }) {
            yield* checkSpendTarget(input.target);

            return yield* spendRepository.insert(Spend.make(input));
          })
        ),
        update: makeCommandOperation(
          UpdateSpendCommand,
          workspaceActor,
          Effect.fn("SpendOperations.update")(function* ({
            input: { id: spendId, patch },
          }) {
            const spend = yield* spendRepository.getById(spendId);

            if (patch.target !== undefined) {
              yield* checkSpendTarget(patch.target);
            }

            return yield* spendRepository.update(
              Spend.make({ ...spend, ...patch })
            );
          })
        ),
        delete: makeCommandOperation(
          DeleteSpendCommand,
          workspaceActor,
          Effect.fn("SpendOperations.delete")(function* ({
            input: { id: spendId },
          }) {
            const spend = yield* spendRepository.getById(spendId);

            return yield* spendRepository.delete(spend);
          })
        ),
      });
    })
  );
}
