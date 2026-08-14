import type { RepositoryError, WorkspaceScope } from "@recount/kernel";
import { Effect, Context, Layer } from "effect";

import { WorkspaceMemberRepository } from "./workspace-member-repository.service.ts";
import {
  createWorkspaceMember,
  WorkspaceMemberCreate,
} from "./workspace-member.entity.ts";
import type { WorkspaceMember } from "./workspace-member.entity.ts";

export const CreateWorkspaceMember = {
  Command: WorkspaceMemberCreate,
};

interface WorkspaceMemberCommandsShape {
  readonly create: (params: {
    scope: WorkspaceScope;
    command: typeof CreateWorkspaceMember.Command.Type;
  }) => Effect.Effect<WorkspaceMember, RepositoryError.Unexpected>;
}

export class WorkspaceMemberCommands extends Context.Service<
  WorkspaceMemberCommands,
  WorkspaceMemberCommandsShape
>()("@recount/workspace-member/WorkspaceMemberCommands") {
  static readonly layer = Layer.effect(
    WorkspaceMemberCommands,
    Effect.gen(function* () {
      const workspaceMemberRepo = yield* WorkspaceMemberRepository;

      return WorkspaceMemberCommands.of({
        create: Effect.fn("WorkspaceMemberCommands.create")(function* ({
          scope,
          command,
        }) {
          return yield* workspaceMemberRepo.insert(
            createWorkspaceMember(scope, command)
          );
        }),
      });
    })
  );
}
