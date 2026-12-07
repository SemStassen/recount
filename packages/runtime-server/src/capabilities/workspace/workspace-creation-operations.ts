import { Workspace, WorkspaceSlugTakenError } from "@recount/domain/workspace";
import {
  generateUuid,
  Transaction,
  UserActor,
  WorkspaceId,
} from "@recount/kernel";
import type { WorkspaceBusyError } from "@recount/kernel";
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

type NewWorkspace = Pick<Workspace, "name" | "slug" | "timeZone">;

interface WorkspaceCreationOperationsShape {
  readonly createWorkspace: (
    newWorkspace: NewWorkspace
  ) => Effect.Effect<Workspace, WorkspaceSlugTakenError | WorkspaceBusyError>;
}

export class WorkspaceCreationOperations extends Context.Service<
  WorkspaceCreationOperations,
  WorkspaceCreationOperationsShape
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
        createWorkspace: Effect.fn(
          "WorkspaceCreationOperations.createWorkspace"
        )(function* (newWorkspace) {
          const workspace = Workspace.make({
            ...newWorkspace,
            id: WorkspaceId.make(generateUuid()),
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

              yield* sessionOperations
                .setLastActiveWorkspace(createdWorkspace.id)
                .pipe(Effect.orDie);

              return createdWorkspace;
            })
          );
        }),
      });
    })
  );
}
