import { Workspace, WorkspaceSlugTakenError } from "@recount/domain/workspace";
import { UserActor, Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { SessionRepository } from "#capabilities/identity/adapters";
import { WorkspaceMemberCreationOperations } from "#capabilities/workspace-member";

import type { CreateWorkspaceCommand } from "./commands.ts";
import { WorkspaceCreationRepository } from "./workspace-creation-repository.ts";

// App routes own these paths, so to anyone choosing a slug they are already taken.
const reservedWorkspaceSlugs = new Set([
  "create-workspace",
  "login",
  "signup",
  "user",
]);

interface WorkspaceCreationOperationsShape {
  readonly create: (
    command: CreateWorkspaceCommand
  ) => Effect.Effect<Workspace, WorkspaceSlugTakenError>;
}

export class WorkspaceCreationOperations extends Context.Service<
  WorkspaceCreationOperations,
  WorkspaceCreationOperationsShape
>()("@recount/runtime-server/WorkspaceCreationOperations") {
  static readonly layer = Layer.effect(
    WorkspaceCreationOperations,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const user = yield* UserActor;

      const workspaceCreationRepository = yield* WorkspaceCreationRepository;

      const workspaceMemberCreationOperations =
        yield* WorkspaceMemberCreationOperations;

      const sessionRepository = yield* SessionRepository;

      return WorkspaceCreationOperations.of({
        create: Effect.fn("WorkspaceCreationOperations.create")(
          function* (command) {
            const workspace = Workspace.make(command);

            if (reservedWorkspaceSlugs.has(workspace.slug)) {
              return yield* new WorkspaceSlugTakenError({
                slug: workspace.slug,
              });
            }

            return yield* transaction.run(
              Effect.gen(function* () {
                const createdWorkspace =
                  yield* workspaceCreationRepository.insert(workspace);

                yield* workspaceMemberCreationOperations.create({
                  workspaceId: createdWorkspace.id,
                  userId: user.userId,
                  fullName: user.fullName,
                  role: "owner",
                });

                yield* sessionRepository.updateLastActiveWorkspace({
                  id: user.sessionId,
                  userId: user.userId,
                  workspaceId: createdWorkspace.id,
                });

                return createdWorkspace;
              })
            );
          }
        ),
      });
    })
  );
}
