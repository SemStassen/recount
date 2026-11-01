import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { UpdateSelfWorkspaceMemberCommand } from "./commands.ts";
import { WorkspaceMemberRepository } from "./workspace-member-repository.ts";
import { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberOperationsShape {
  readonly updateSelf: (
    command: UpdateSelfWorkspaceMemberCommand
  ) => Effect.Effect<WorkspaceMember>;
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

      return WorkspaceMemberOperations.of({
        updateSelf: Effect.fn("WorkspaceMemberOperations.updateSelf")(
          function* ({ input: { patch } }) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const member = yield* workspaceMemberRepository.getActingMember;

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
