import { Transaction, WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { UpdateSelfWorkspaceMemberCommand } from "./commands.ts";
import type { WorkspaceMemberNotFoundError } from "./workspace-member-errors.ts";
import { WorkspaceMemberRepository } from "./workspace-member-repository.ts";
import { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberOperationsShape {
  readonly updateSelf: (
    command: UpdateSelfWorkspaceMemberCommand
  ) => Effect.Effect<WorkspaceMember, WorkspaceMemberNotFoundError>;
}

export class WorkspaceMemberOperations extends Context.Service<
  WorkspaceMemberOperations,
  WorkspaceMemberOperationsShape
>()("@recount/workspace-member/WorkspaceMemberOperations") {
  static readonly layer = Layer.effect(
    WorkspaceMemberOperations,
    Effect.gen(function* () {
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const transaction = yield* Transaction;
      const actor = yield* WorkspaceActor;

      return WorkspaceMemberOperations.of({
        updateSelf: Effect.fn("WorkspaceMemberOperations.updateSelf")(
          function* ({ input: { patch } }) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const member = yield* workspaceMemberRepository.getById(
                  actor.workspaceMemberId
                );

                return yield* workspaceMemberRepository.update(
                  WorkspaceMember.make({ ...member, ...patch })
                );
              })
            );
          }
        ),
      });
    })
  );
}
