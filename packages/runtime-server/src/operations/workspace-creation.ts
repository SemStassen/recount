import {
  UuidGenerator,
  SessionActor,
  Transaction,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { Workspace } from "@recount/modules/workspace";
import { WorkspaceSlugReservedError } from "@recount/modules/workspace";
import {
  WorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/modules/workspace-member";
import { Context, Effect, Layer } from "effect";

import { SessionRepository } from "#modules/identity";
import { WorkspaceCreationRepository } from "#modules/workspace";
import { WorkspaceMemberCreationRepository } from "#modules/workspace-member";

const reservedWorkspaceSlugs = new Set([
  "create-workspace",
  "login",
  "signup",
  "user",
]);

export class WorkspaceCreationOperations extends Context.Service<WorkspaceCreationOperations>()(
  "@recount/runtime-server/WorkspaceCreationOperations",
  {
    make: Effect.gen(function* () {
      const transaction = yield* Transaction;
      const ids = yield* UuidGenerator;

      const workspaceServerRepo = yield* WorkspaceCreationRepository;
      const workspaceMemberRepo = yield* WorkspaceMemberCreationRepository;
      const sessionRepo = yield* SessionRepository;

      return {
        createWorkspace: (workspace: Workspace) =>
          Effect.gen(function* () {
            if (reservedWorkspaceSlugs.has(workspace.slug)) {
              return yield* new WorkspaceSlugReservedError({
                slug: workspace.slug,
              });
            }

            const session = yield* SessionActor;

            return yield* transaction.run(
              Effect.gen(function* () {
                const createdWorkspace =
                  yield* workspaceServerRepo.insert(workspace);

                const { userFullName } = session;

                const username = WorkspaceMemberUsername.make(
                  userFullName.trim().split(/\s+/u)[0] ?? userFullName
                );

                yield* workspaceMemberRepo.insert({
                  workspaceId: createdWorkspace.id,
                  workspaceMember: WorkspaceMember.make({
                    id: WorkspaceMemberId.make(yield* ids.next),
                    userId: session.userId,
                    role: "owner",
                    username,
                  }),
                });

                yield* sessionRepo.setLastActiveWorkspace({
                  id: session.sessionId,
                  userId: session.userId,
                  workspaceId: createdWorkspace.id,
                });

                return createdWorkspace;
              })
            );
          }),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    WorkspaceCreationOperations,
    WorkspaceCreationOperations.make
  );
}
