import {
  WorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import { generateUuid, WorkspaceMemberId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { CreateWorkspaceMemberCommand } from "./commands.ts";
import { WorkspaceMemberCreationRepository } from "./workspace-member-creation-repository.ts";

interface WorkspaceMemberCreationOperationsShape {
  readonly create: (
    command: CreateWorkspaceMemberCommand
  ) => Effect.Effect<WorkspaceMember>;
}

/** The calling workflow authorizes admission and chooses the granted role. */
export class WorkspaceMemberCreationOperations extends Context.Service<
  WorkspaceMemberCreationOperations,
  WorkspaceMemberCreationOperationsShape
>()(
  "@recount/runtime-server/workspace-member/WorkspaceMemberCreationOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceMemberCreationOperations,
    Effect.gen(function* () {
      const workspaceMemberCreationRepository =
        yield* WorkspaceMemberCreationRepository;

      return WorkspaceMemberCreationOperations.of({
        create: Effect.fn("WorkspaceMemberCreationOperations.create")(
          function* (command) {
            const username = WorkspaceMemberUsername.make(
              command.fullName.trim().split(/\s+/u)[0] ?? command.fullName
            );

            const workspaceMember = WorkspaceMember.make({
              id: WorkspaceMemberId.make(generateUuid()),
              userId: command.userId,
              role: command.role,
              username,
            });

            return yield* workspaceMemberCreationRepository.insert({
              workspaceId: command.workspaceId,
              workspaceMember,
            });
          }
        ),
      });
    })
  );
}
