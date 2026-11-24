import type { WorkspaceMember } from "@recount/domain/workspace-member";
import { WorkspaceActor } from "@recount/kernel";
import { WorkspaceMemberRpcs } from "@recount/protocol/rpc/workspace-member";
import { Effect } from "effect";

import { FileUrls } from "#capabilities/file";
import {
  WorkspaceMemberManagementOperations,
  WorkspaceMemberQueries,
} from "#capabilities/workspace-member";
import { withWorkspaceExecution } from "#execution";

const toWorkspaceMemberResponse = Effect.fnUntraced(function* <
  Variant extends WorkspaceMember,
>(workspaceMember: Variant) {
  const workspaceActor = yield* WorkspaceActor;
  const fileUrls = yield* FileUrls;

  return {
    ...workspaceMember,
    avatarUrl:
      workspaceMember.avatarFileId === null
        ? null
        : fileUrls.make({
            workspaceId: workspaceActor.workspaceId,
            fileId: workspaceMember.avatarFileId,
          }),
  };
});

export const workspaceMemberRpcHandlersLayer = WorkspaceMemberRpcs.toLayer({
  "workspace-member/get-self": Effect.fn("Rpc.WorkspaceMember.getSelf")(
    function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;

      const activeWorkspaceMember = yield* workspaceMemberQueries.getSelf;

      return yield* toWorkspaceMemberResponse(activeWorkspaceMember);
    },
    withWorkspaceExecution
  ),
  "workspace-member/list": Effect.fn("Rpc.WorkspaceMember.list")(function* () {
    const workspaceMemberQueries = yield* WorkspaceMemberQueries;

    const members = yield* workspaceMemberQueries.list;

    return yield* Effect.forEach(members, toWorkspaceMemberResponse, {
      concurrency: 1,
    });
  }, withWorkspaceExecution),
  "workspace-member/ChangeWorkspaceMemberRole": Effect.fn(
    "Rpc.WorkspaceMember.changeRole"
  )(function* (command) {
    const workspaceMemberManagementOperations =
      yield* WorkspaceMemberManagementOperations;

    return yield* workspaceMemberManagementOperations.changeRole(command);
  }, withWorkspaceExecution),
  "workspace-member/LeaveWorkspace": Effect.fn("Rpc.WorkspaceMember.leave")(
    function* (command) {
      const workspaceMemberManagementOperations =
        yield* WorkspaceMemberManagementOperations;

      return yield* workspaceMemberManagementOperations.leave(command);
    },
    withWorkspaceExecution
  ),
  "workspace-member/SuspendWorkspaceMember": Effect.fn(
    "Rpc.WorkspaceMember.suspend"
  )(function* (command) {
    const workspaceMemberManagementOperations =
      yield* WorkspaceMemberManagementOperations;

    return yield* workspaceMemberManagementOperations.suspend(command);
  }, withWorkspaceExecution),
});
