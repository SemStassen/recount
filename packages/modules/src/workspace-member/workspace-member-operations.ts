import { Transaction, WorkspaceActor } from "@recount/kernel";
import type { RepositoryError, TransactionError } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { WorkspaceMemberNotFoundError } from "./workspace-member-errors.ts";
import { WorkspaceMemberRepository } from "./workspace-member-repository.ts";
import { updateWorkspaceMember } from "./workspace-member.ts";
import type {
  WorkspaceMember,
  WorkspaceMemberPatch,
} from "./workspace-member.ts";

interface WorkspaceMemberOperationsShape {
  readonly updateSelf: (
    patch: WorkspaceMemberPatch
  ) => Effect.Effect<
    WorkspaceMember,
    WorkspaceMemberNotFoundError | RepositoryError.Unexpected | TransactionError
  >;
}

export class WorkspaceMemberOperations extends Context.Service<
  WorkspaceMemberOperations,
  WorkspaceMemberOperationsShape
>()("@recount/workspace-member/WorkspaceMemberOperations") {
  static readonly layer = Layer.effect(
    WorkspaceMemberOperations,
    Effect.gen(function* () {
      const workspaceMemberRepo = yield* WorkspaceMemberRepository;
      const transaction = yield* Transaction;
      const actor = yield* WorkspaceActor;

      return WorkspaceMemberOperations.of({
        updateSelf: Effect.fn("WorkspaceMemberOperations.updateSelf")(
          function* (patch) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const member = yield* workspaceMemberRepo.getById(
                  actor.workspaceMemberId
                );

                return yield* workspaceMemberRepo.update(
                  updateWorkspaceMember(member, patch)
                );
              })
            );
          }
        ),
      });
    })
  );
}
