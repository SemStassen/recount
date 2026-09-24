import {
  generateUUID,
  SessionActor,
  Transaction,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Workspace } from "@recount/modules/workspace";
import { Context, Effect, Layer } from "effect";

import { SessionRepository } from "#modules/identity";
import type { CreateWorkspaceCommand } from "#modules/workspace";
import {
  WorkspaceRepository,
  WorkspaceSlugReservedError,
} from "#modules/workspace";
import {
  WorkspaceMember,
  WorkspaceMemberRepository,
  WorkspaceMemberUsername,
} from "#modules/workspace-member";

const reservedWorkspaceSlugs = new Set([
  "create-workspace",
  "login",
  "signup",
  "user",
]);

export class WorkspaceOperations extends Context.Service<WorkspaceOperations>()(
  "@recount/runtime-server/WorkspaceOperations",
  {
    make: Effect.gen(function* () {
      const transaction = yield* Transaction;

      const workspaceServerRepo = yield* WorkspaceRepository;
      const workspaceMemberRepo = yield* WorkspaceMemberRepository;
      const sessionRepo = yield* SessionRepository;

      return {
        createWorkspace: (command: CreateWorkspaceCommand) =>
          Effect.gen(function* () {
            if (reservedWorkspaceSlugs.has(command.slug)) {
              return yield* Effect.fail(
                new WorkspaceSlugReservedError({ slug: command.slug })
              );
            }

            const session = yield* SessionActor;

            return yield* transaction.run(
              Effect.gen(function* () {
                const workspace = yield* workspaceServerRepo.insert(
                  Workspace.make(command)
                );

                const { userFullName } = session;

                const username = WorkspaceMemberUsername.make(
                  userFullName.trim().split(/\s+/u)[0] ?? userFullName
                );

                yield* workspaceMemberRepo.insert({
                  workspaceId: workspace.id,
                  workspaceMember: WorkspaceMember.make({
                    id: WorkspaceMemberId.make(generateUUID()),
                    userId: session.userId,
                    role: "owner",
                    username,
                  }),
                });

                yield* sessionRepo.setLastActiveWorkspace({
                  id: session.sessionId,
                  userId: session.userId,
                  workspaceId: workspace.id,
                });

                return workspace;
              })
            );
          }),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    WorkspaceOperations,
    WorkspaceOperations.make
  );
}
