import type {
  ActiveWorkspaceMember,
  SuspendWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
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
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperations } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Array, Context, Effect, Layer, Option } from "effect";

import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

export class WorkspaceMemberManagementOperations extends Context.Service<
  WorkspaceMemberManagementOperations,
  CommandOperations<typeof actionCommands, WorkspaceTransactionError>
>()(
  "@recount/runtime-server/workspace-member/WorkspaceMemberManagementOperations"
) {
  static readonly layer = Layer.effect(
    WorkspaceMemberManagementOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const workspaceTransaction = yield* WorkspaceTransaction;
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

      const recordSuspension = Effect.fnUntraced(function* ({
        workspaceMemberId,
      }: SuspendWorkspaceMemberCommand) {
        const workspaceMember =
          yield* workspaceMemberRepository.getById(workspaceMemberId);

        if (!WorkspaceMember.isAnyOf(["active"])(workspaceMember)) {
          return Option.none();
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
          yield* workspaceMemberLookupRepository.findUser(workspaceMemberId);

        if (Option.isNone(maybeUser)) {
          return Option.none();
        }

        const workspace = yield* workspaceLookupRepository
          .getById(workspaceActor.workspaceId)
          .pipe(
            Effect.catchTag("workspace/WorkspaceNotFoundError", Effect.die)
          );

        return Option.some({
          email: maybeUser.value.email,
          workspace,
        });
      }, workspaceTransaction.withTransaction);

      return WorkspaceMemberManagementOperations.of({
        "workspace-member/ChangeWorkspaceMemberRole": makeCommandOperation(
          actionCommands.ChangeWorkspaceMemberRoleCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ workspaceMemberId, role }) {
            const activeWorkspaceMembers =
              yield* workspaceMemberRepository.listActive;

            const actor = yield* findActor(activeWorkspaceMembers);

            const workspaceMember = yield* Array.findFirst(
              activeWorkspaceMembers,
              ({ id }) => id === workspaceMemberId
            ).pipe(
              Effect.fromOption,
              Effect.mapError(
                () => new WorkspaceMemberNotFoundError({ workspaceMemberId })
              )
            );

            const changedWorkspaceMember = yield* changeWorkspaceMemberRole({
              actor,
              workspaceMember,
              role,
              activeWorkspaceMembers,
            });

            yield* workspaceMemberRepository.update(changedWorkspaceMember);
          }, workspaceTransaction.withTransaction)
        ),
        "workspace-member/LeaveWorkspace": makeCommandOperation(
          actionCommands.LeaveWorkspaceCommand,
          workspaceActor,
          Effect.fnUntraced(function* () {
            const activeWorkspaceMembers =
              yield* workspaceMemberRepository.listActive;

            const actor = yield* findActor(activeWorkspaceMembers);

            const inactiveWorkspaceMember = yield* leaveWorkspace({
              workspaceMember: actor,
              activeWorkspaceMembers,
            });

            yield* workspaceMemberRepository.update(inactiveWorkspaceMember);
          }, workspaceTransaction.withTransaction)
        ),
        "workspace-member/SuspendWorkspaceMember": makeCommandOperation(
          actionCommands.SuspendWorkspaceMemberCommand,
          workspaceActor,
          Effect.fnUntraced(function* (command) {
            const suspensionNotice = yield* recordSuspension(command);

            if (Option.isNone(suspensionNotice)) {
              return;
            }

            yield* mailer
              .sendWorkspaceMemberSuspended(suspensionNotice.value)
              .pipe(
                Effect.catchCause((cause) =>
                  Effect.logError(
                    "Workspace member suspension delivery failed",
                    cause
                  )
                )
              );
          })
        ),
      });
    })
  );
}
