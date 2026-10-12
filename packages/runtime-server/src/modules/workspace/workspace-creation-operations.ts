import { UserActor, Transaction } from "@recount/kernel";
import type { RepositoryError, TransactionError } from "@recount/kernel";
import type { Workspace } from "@recount/modules/workspace";
import { WorkspaceSlugReservedError } from "@recount/modules/workspace";
import { Context, Effect, Layer } from "effect";

import { SessionRepository } from "#modules/identity/composition";
import { WorkspaceMemberCreationOperations } from "#modules/workspace-member";

import { WorkspaceCreationRepository } from "./workspace-creation-repository.ts";

const reservedWorkspaceSlugs = new Set([
  "create-workspace",
  "login",
  "signup",
  "user",
]);

interface WorkspaceCreationOperationsShape {
  readonly create: (
    workspace: Workspace
  ) => Effect.Effect<
    Workspace,
    WorkspaceSlugReservedError | RepositoryError.Unexpected | TransactionError
  >;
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

      const workspaceCreationRepo = yield* WorkspaceCreationRepository;

      const workspaceMemberCreationOperations =
        yield* WorkspaceMemberCreationOperations;

      const sessionRepo = yield* SessionRepository;

      return WorkspaceCreationOperations.of({
        create: Effect.fn("WorkspaceCreationOperations.create")(function* (
          workspace: Workspace
        ) {
          if (reservedWorkspaceSlugs.has(workspace.slug)) {
            return yield* new WorkspaceSlugReservedError({
              slug: workspace.slug,
            });
          }

          return yield* transaction.run(
            Effect.gen(function* () {
              const createdWorkspace =
                yield* workspaceCreationRepo.insert(workspace);

              yield* workspaceMemberCreationOperations.create({
                workspaceId: createdWorkspace.id,
                userId: user.userId,
                fullName: user.fullName,
                role: "owner",
              });

              yield* sessionRepo.setLastActiveWorkspace({
                id: user.sessionId,
                userId: user.userId,
                workspaceId: createdWorkspace.id,
              });

              return createdWorkspace;
            })
          );
        }),
      });
    })
  );
}
