import {
  ActiveWorkspaceMember,
  claimWorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import { generateUuid, WorkspaceMemberId } from "@recount/kernel";
import type { UserId, WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { WorkspaceMemberCreationRepository } from "./workspace-member-creation-repository.ts";

interface NewWorkspaceMember {
  readonly workspaceId: WorkspaceId;
  readonly userId: UserId;
  readonly fullName: string;
  readonly role: WorkspaceRole;
}

interface WorkspaceMemberAdmission extends NewWorkspaceMember {
  readonly inactiveWorkspaceMemberId: WorkspaceMemberId | null;
}

interface WorkspaceMemberCreationOperationsShape {
  readonly create: (
    newWorkspaceMember: NewWorkspaceMember
  ) => Effect.Effect<ActiveWorkspaceMember>;
  /** Claims the Inactive Workspace Member of the admission while it is still Inactive. Otherwise creates a Workspace Member. */
  readonly admit: (
    admission: WorkspaceMemberAdmission
  ) => Effect.Effect<ActiveWorkspaceMember>;
}

/** The calling workflow authorizes admission and chooses the granted role. */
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

      const create = Effect.fn("WorkspaceMemberCreationOperations.create")(
        function* (newWorkspaceMember: NewWorkspaceMember) {
          const firstToken =
            newWorkspaceMember.fullName.trim().split(/\s+/u)[0] ?? "";

          const username = WorkspaceMemberUsername.make(
            firstToken.length > 0 ? firstToken : "Member"
          );

          return yield* workspaceMemberCreationRepository.insert({
            workspaceId: newWorkspaceMember.workspaceId,
            workspaceMember: ActiveWorkspaceMember.make({
              avatarFileId: null,
              status: "active",
              id: WorkspaceMemberId.make(generateUuid()),
              userId: newWorkspaceMember.userId,
              role: newWorkspaceMember.role,
              username,
            }),
          });
        }
      );

      return WorkspaceMemberCreationOperations.of({
        create,
        admit: Effect.fn("WorkspaceMemberCreationOperations.admit")(
          function* (admission) {
            if (admission.inactiveWorkspaceMemberId === null) {
              return yield* create(admission);
            }

            const workspaceMember =
              yield* workspaceMemberCreationRepository.getById({
                workspaceId: admission.workspaceId,
                workspaceMemberId: admission.inactiveWorkspaceMemberId,
              });

            const activeWorkspaceMember = claimWorkspaceMember(
              workspaceMember,
              admission.userId,
              admission.role
            );

            // Another invitation for the same Workspace Member claimed it first.
            if (Option.isNone(activeWorkspaceMember)) {
              return yield* create(admission);
            }

            return yield* workspaceMemberCreationRepository.update({
              workspaceId: admission.workspaceId,
              workspaceMember: activeWorkspaceMember.value,
            });
          }
        ),
      });
    })
  );
}
