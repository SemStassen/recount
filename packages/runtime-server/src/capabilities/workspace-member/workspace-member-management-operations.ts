import type { ActiveWorkspaceMember } from "@recount/domain/workspace-member";
import {
  changeWorkspaceMemberRole,
  leaveWorkspace,
  suspendWorkspaceMember,
  WorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import * as actionCommands from "@recount/domain/workspace-member/action-commands";
import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { WorkspaceMemberRepository } from "@recount/domain/workspace-member/ports";
import { WorkspaceLookupRepository } from "@recount/domain/workspace/operations";
import { WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Array, Context, Effect, Layer, Option } from "effect";

import { makeWorkspaceActionOperation } from "#command/workspace-action-operation";
import type { WorkspaceActionOperations } from "#command/workspace-action-operation";

export class WorkspaceMemberManagementOperations extends Context.Service<
  WorkspaceMemberManagementOperations,
  WorkspaceActionOperations<typeof actionCommands>
>()(
  "@recount/runtime-server/workspace-member/WorkspaceMemberManagementOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceMemberManagementOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const mailer = yield* Mailer;

      const findActor = (
        activeWorkspaceMembers: ReadonlyArray<ActiveWorkspaceMember>
      ) =>
        Option.match(
          Array.findFirst(
            activeWorkspaceMembers,
            ({ id }) => id === workspaceActor.workspaceMemberId
          ),
          {
            onNone: () =>
              Effect.die(
                new Error(
                  "Verified active WorkspaceActor missing from listActive."
                )
              ),
            onSome: Effect.succeed,
          }
        );

      return WorkspaceMemberManagementOperations.of({
        "workspace-member/ChangeWorkspaceMemberRole":
          makeWorkspaceActionOperation(
            actionCommands.ChangeWorkspaceMemberRoleCommand,
            workspaceActor,
            {
              apply: Effect.fnUntraced(function* ({ workspaceMemberId, role }) {
                const activeWorkspaceMembers =
                  yield* workspaceMemberRepository.listActive;

                const actor = yield* findActor(activeWorkspaceMembers);

                const workspaceMember = yield* Array.findFirst(
                  activeWorkspaceMembers,
                  ({ id }) => id === workspaceMemberId
                ).pipe(
                  Effect.fromOption,
                  Effect.mapError(
                    () =>
                      new WorkspaceMemberNotFoundError({ workspaceMemberId })
                  )
                );

                const changedWorkspaceMember = yield* changeWorkspaceMemberRole(
                  {
                    actor,
                    workspaceMember,
                    role,
                    activeWorkspaceMembers,
                  }
                );

                yield* workspaceMemberRepository.update(changedWorkspaceMember);
              }),
            }
          ),
        "workspace-member/LeaveWorkspace": makeWorkspaceActionOperation(
          actionCommands.LeaveWorkspaceCommand,
          workspaceActor,
          {
            apply: Effect.fnUntraced(function* () {
              const activeWorkspaceMembers =
                yield* workspaceMemberRepository.listActive;

              const actor = yield* findActor(activeWorkspaceMembers);

              const inactiveWorkspaceMember = yield* leaveWorkspace({
                workspaceMember: actor,
                activeWorkspaceMembers,
              });

              yield* workspaceMemberRepository.update(inactiveWorkspaceMember);
            }),
          }
        ),
        "workspace-member/SuspendWorkspaceMember": makeWorkspaceActionOperation(
          actionCommands.SuspendWorkspaceMemberCommand,
          workspaceActor,
          {
            apply: Effect.fnUntraced(function* (
              { workspaceMemberId },
              { afterCommit }
            ) {
              const workspaceMember =
                yield* workspaceMemberRepository.getById(workspaceMemberId);

              if (!WorkspaceMember.isAnyOf(["active"])(workspaceMember)) {
                return;
              }

              const inactiveWorkspaceMember = yield* suspendWorkspaceMember(
                {
                  id: workspaceActor.workspaceMemberId,
                  role: workspaceActor.role,
                },
                workspaceMember
              );

              yield* workspaceMemberRepository.update(inactiveWorkspaceMember);

              const maybeUser =
                yield* workspaceMemberLookupRepository.findUser(
                  workspaceMemberId
                );

              if (Option.isNone(maybeUser)) {
                return;
              }

              const workspace = yield* workspaceLookupRepository
                .getById(workspaceActor.workspaceId)
                .pipe(
                  Effect.catchTag(
                    "workspace/WorkspaceNotFoundError",
                    Effect.die
                  )
                );

              yield* afterCommit(
                mailer.sendWorkspaceMemberSuspended({
                  email: maybeUser.value.email,
                  workspace,
                })
              );
            }),
          }
        ),
      });
    })
  );
}
