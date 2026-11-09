import {
  ActiveWorkspaceMember,
  claimImportedWorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import { generateUuid, WorkspaceMemberId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import type { Option } from "effect";

import type {
  ClaimImportedWorkspaceMemberCommand,
  CreateWorkspaceMemberCommand,
} from "./commands.ts";
import { WorkspaceMemberCreationRepository } from "./workspace-member-creation-repository.ts";

/** The calling workflow authorizes admission and chooses the granted role. */
interface WorkspaceMemberCreationOperationsShape {
  readonly create: (
    command: CreateWorkspaceMemberCommand
  ) => Effect.Effect<ActiveWorkspaceMember>;
  /** None when another User claimed the Member first. */
  readonly claimImported: (
    command: ClaimImportedWorkspaceMemberCommand
  ) => Effect.Effect<Option.Option<ActiveWorkspaceMember>>;
}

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

            const workspaceMember = ActiveWorkspaceMember.make({
              status: "active",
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
        claimImported: Effect.fn(
          "WorkspaceMemberCreationOperations.claimImported"
        )(function* (command) {
          return yield* workspaceMemberCreationRepository.updateImported({
            workspaceId: command.workspaceId,
            workspaceMember: claimImportedWorkspaceMember(
              command.workspaceMember,
              command.userId,
              command.role
            ),
          });
        }),
      });
    })
  );
}
