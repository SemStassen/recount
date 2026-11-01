import { Transaction, WorkspaceActor } from "@recount/kernel";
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
>()("@recount/domain/WorkspaceMemberOperations") {
  static readonly layer = Layer.effect(
    WorkspaceMemberOperations,
    Effect.gen(function* () {
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const transaction = yield* Transaction;
      const workspaceActor = yield* WorkspaceActor;

      return WorkspaceMemberOperations.of({
        updateSelf: Effect.fn("WorkspaceMemberOperations.updateSelf")(
          function* ({ input: { patch } }) {
            // The Workspace middleware verified the acting membership.
            const member = yield* workspaceMemberRepository
              .getById(workspaceActor.workspaceMemberId)
              .pipe(Effect.orDie);

            return yield* workspaceMemberRepository.update(
              WorkspaceMember.make({ ...member, ...patch })
            );
          },
          transaction.run
        ),
      });
    })
  );
}
