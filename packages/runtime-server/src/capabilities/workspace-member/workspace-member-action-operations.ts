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
import { AfterCommit, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Array, Context, Effect, Layer, Option } from "effect";

import { makeWorkspaceActionOperation } from "#command/workspace-action-operation";
import type { WorkspaceActionOperationsOf } from "#command/workspace-action-operation";

export class WorkspaceMemberActionOperations extends Context.Service<
  WorkspaceMemberActionOperations,
  WorkspaceActionOperationsOf<typeof actionCommands>
>()(
  "@recount/runtime-server/workspace-member/WorkspaceMemberActionOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceMemberActionOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const workspaceLookupRepository = yield* WorkspaceLookupRepository;

      const workspaceMemberLookupRepository =
        yield* WorkspaceMemberLookupRepository;

      const mailer = yield* Mailer;

      const afterCommit = yield* AfterCommit;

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

      return WorkspaceMemberActionOperations.of({
        "workspace-member/ChangeWorkspaceMemberRole":
          yield* makeWorkspaceActionOperation(
            actionCommands.ChangeWorkspaceMemberRoleCommand,
            {
              *apply({ workspaceMemberId, role }) {
                const activeWorkspaceMembers =
                  yield* workspaceMemberRepository.listActive;

                const actor = yield* findActor(activeWorkspaceMembers);

                const workspaceMember = yield* Option.match(
                  Array.findFirst(
                    activeWorkspaceMembers,
                    ({ id }) => id === workspaceMemberId
                  ),
                  {
                    onNone: () =>
                      new WorkspaceMemberNotFoundError({ workspaceMemberId }),
                    onSome: Effect.succeed,
                  }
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
              },
            }
          ),
        "workspace-member/LeaveWorkspace": yield* makeWorkspaceActionOperation(
          actionCommands.LeaveWorkspaceCommand,
          {
            *apply() {
              const activeWorkspaceMembers =
                yield* workspaceMemberRepository.listActive;

              const actor = yield* findActor(activeWorkspaceMembers);

              const inactiveWorkspaceMember = yield* leaveWorkspace({
                workspaceMember: actor,
                activeWorkspaceMembers,
              });

              yield* workspaceMemberRepository.update(inactiveWorkspaceMember);
            },
          }
        ),
        "workspace-member/SuspendWorkspaceMember":
          yield* makeWorkspaceActionOperation(
            actionCommands.SuspendWorkspaceMemberCommand,
            {
              *apply({ workspaceMemberId }) {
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

                yield* workspaceMemberRepository.update(
                  inactiveWorkspaceMember
                );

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

                yield* afterCommit.run(
                  mailer.sendWorkspaceMemberSuspended({
                    email: maybeUser.value.email,
                    workspace,
                  })
                );
              },
            }
          ),
      });
    })
  );
}
