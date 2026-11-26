import { Workspace, WorkspaceSlugTakenError } from "@recount/domain/workspace";
import * as userCommands from "@recount/domain/workspace/user-commands";
import {
  makeUserCommandOperation,
  Transaction,
  UserActor,
} from "@recount/kernel";
import type { UserCommandOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { SessionOperations } from "#capabilities/identity";
import { WorkspaceMemberCreationOperations } from "#capabilities/workspace-member";

import { WorkspaceCreationRepository } from "./workspace-creation-repository.ts";

// App routes own these paths, so to anyone choosing a slug they are already taken.
const reservedWorkspaceSlugs = new Set([
  "create-workspace",
  "login",
  "signup",
  "user",
]);

export class WorkspaceCreationOperations extends Context.Service<
  WorkspaceCreationOperations,
  UserCommandOperations<typeof userCommands>
>()("@recount/runtime-server/workspace/WorkspaceCreationOperations") {
  static readonly layer = Layer.effect(
    WorkspaceCreationOperations,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const userActor = yield* UserActor;

      const workspaceCreationRepository = yield* WorkspaceCreationRepository;

      const workspaceMemberCreationOperations =
        yield* WorkspaceMemberCreationOperations;

      const sessionOperations = yield* SessionOperations;

      return WorkspaceCreationOperations.of({
        "workspace/CreateWorkspace": makeUserCommandOperation(
          userCommands.CreateWorkspaceCommand,
          Effect.fnUntraced(function* ({ workspaceId, ...fields }) {
            const workspace = Workspace.make({
              ...fields,
              id: workspaceId,
              logoFileId: null,
            });

            if (reservedWorkspaceSlugs.has(workspace.slug)) {
              return yield* new WorkspaceSlugTakenError({
                slug: workspace.slug,
              });
            }

            return yield* transaction.withTransaction(workspace.id)(
              Effect.gen(function* () {
                const createdWorkspace =
                  yield* workspaceCreationRepository.insert(workspace);

                yield* workspaceMemberCreationOperations.create({
                  workspaceId: createdWorkspace.id,
                  userId: userActor.userId,
                  fullName: userActor.fullName,
                  role: "owner",
                });

                yield* sessionOperations.setLastActiveWorkspace(
                  createdWorkspace.id
                );

                return createdWorkspace;
              })
            );
          })
        ),
      });
    })
  );
}
