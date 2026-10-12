import { generateUUID, WorkspaceMemberId } from "@recount/kernel";
import type {
  UserId,
  WorkspaceId,
  WorkspaceRole,
  RepositoryError,
} from "@recount/kernel";
import {
  WorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/modules/workspace-member";
import { Context, Effect, Layer } from "effect";

import { WorkspaceMemberCreationRepository } from "./workspace-member-creation-repository.ts";

/** The calling workflow authorizes admission and chooses the granted role. */
interface WorkspaceMemberCreationOperationsShape {
  readonly create: (params: {
    workspaceId: WorkspaceId;
    userId: UserId;
    fullName: string;
    role: WorkspaceRole;
  }) => Effect.Effect<WorkspaceMember, RepositoryError.Unexpected>;
}

export class WorkspaceMemberCreationOperations extends Context.Service<
  WorkspaceMemberCreationOperations,
  WorkspaceMemberCreationOperationsShape
>()("@recount/runtime-server/WorkspaceMemberCreationOperations") {
  static readonly layer = Layer.effect(
    WorkspaceMemberCreationOperations,
    Effect.gen(function* () {
      const workspaceMemberCreationRepo =
        yield* WorkspaceMemberCreationRepository;

      return WorkspaceMemberCreationOperations.of({
        create: Effect.fn("WorkspaceMemberCreationOperations.create")(
          function* (params) {
            const username = WorkspaceMemberUsername.make(
              params.fullName.trim().split(/\s+/u)[0] ?? params.fullName
            );

            const workspaceMember = WorkspaceMember.make({
              id: WorkspaceMemberId.make(generateUUID()),
              userId: params.userId,
              role: params.role,
              username,
            });

            return yield* workspaceMemberCreationRepo.insert({
              workspaceId: params.workspaceId,
              workspaceMember,
            });
          }
        ),
      });
    })
  );
}
