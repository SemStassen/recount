import type { CreateWorkspaceCommand } from "@recount/domain/workspace";
import { Workspace, WorkspaceSlugTakenError } from "@recount/domain/workspace";
import { WorkspaceMember } from "@recount/domain/workspace-member";
import { SelfWorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { Transaction, UserActor } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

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

interface WorkspaceCreationOperationsShape {
  readonly create: (
    command: CreateWorkspaceCommand
  ) => Effect.Effect<Workspace, WorkspaceSlugTakenError>;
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

      const selfWorkspaceMemberLookupRepository =
        yield* SelfWorkspaceMemberLookupRepository;

      const workspaceMemberCreationOperations =
        yield* WorkspaceMemberCreationOperations;

      const sessionOperations = yield* SessionOperations;

      return WorkspaceCreationOperations.of({
        create: Effect.fn("WorkspaceCreationOperations.create")(function* ({
          workspaceId,
          ...fields
        }) {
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
              const maybeExisting = yield* workspaceCreationRepository.findById(
                workspace.id
              );

              if (Option.isSome(maybeExisting)) {
                const existing = maybeExisting.value;

                const maybeSelfMember =
                  yield* selfWorkspaceMemberLookupRepository.findByWorkspace(
                    existing.id
                  );

                const isSameCreatorRetry =
                  existing.slug === workspace.slug &&
                  Option.exists(
                    maybeSelfMember,
                    (member) =>
                      WorkspaceMember.isAnyOf(["active"])(member) &&
                      member.role === "owner"
                  );

                if (isSameCreatorRetry) {
                  yield* sessionOperations.setLastActiveWorkspace({
                    workspaceId: existing.id,
                  });

                  return existing;
                }

                return yield* Effect.die(
                  new Error(
                    `Workspace id ${workspace.id} already belongs to another Workspace.`
                  )
                );
              }

              const createdWorkspace =
                yield* workspaceCreationRepository.insert(workspace);

              yield* workspaceMemberCreationOperations.create({
                workspaceId: createdWorkspace.id,
                userId: userActor.userId,
                fullName: userActor.fullName,
                role: "owner",
              });

              yield* sessionOperations.setLastActiveWorkspace({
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
