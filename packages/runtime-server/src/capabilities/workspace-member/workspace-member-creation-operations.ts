import {
  ActiveWorkspaceMember,
  canClaimWorkspaceMember,
  claimInactiveWorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import { generateUuid, WorkspaceMemberId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type {
  AdmitWorkspaceMemberCommand,
  CreateWorkspaceMemberCommand,
} from "./commands.ts";
import { WorkspaceMemberCreationRepository } from "./workspace-member-creation-repository.ts";

interface WorkspaceMemberCreationOperationsShape {
  readonly create: (
    command: CreateWorkspaceMemberCommand
  ) => Effect.Effect<ActiveWorkspaceMember>;
  /** Claims the Inactive Member of the Command while it is still Inactive. Otherwise creates a Member. */
  readonly admit: (
    command: AdmitWorkspaceMemberCommand
  ) => Effect.Effect<ActiveWorkspaceMember>;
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

      const create = Effect.fn("WorkspaceMemberCreationOperations.create")(
        function* (command: CreateWorkspaceMemberCommand) {
          const username = WorkspaceMemberUsername.make(
            command.fullName.trim().split(/\s+/u)[0] ?? command.fullName
          );

          const activeWorkspaceMember = ActiveWorkspaceMember.make({
            status: "active",
            id: WorkspaceMemberId.make(generateUuid()),
            userId: command.userId,
            role: command.role,
            username,
          });

          yield* workspaceMemberCreationRepository.insert({
            workspaceId: command.workspaceId,
            workspaceMember: activeWorkspaceMember,
          });

          return activeWorkspaceMember;
        }
      );

      return WorkspaceMemberCreationOperations.of({
        create,
        admit: Effect.fn("WorkspaceMemberCreationOperations.admit")(
          function* (command) {
            if (command.inactiveWorkspaceMemberId === null) {
              return yield* create(command);
            }

            const workspaceMember =
              yield* workspaceMemberCreationRepository.getById({
                workspaceId: command.workspaceId,
                workspaceMemberId: command.inactiveWorkspaceMemberId,
              });

            // Another invitation for the same Member claimed it first.
            if (!canClaimWorkspaceMember(workspaceMember, command.userId)) {
              return yield* create(command);
            }

            const activeWorkspaceMember = claimInactiveWorkspaceMember(
              workspaceMember,
              command.userId,
              command.role
            );

            yield* workspaceMemberCreationRepository.update({
              workspaceId: command.workspaceId,
              workspaceMember: activeWorkspaceMember,
            });

            return activeWorkspaceMember;
          }
        ),
      });
    })
  );
}
