import type { WorkspaceMember } from "@recount/domain/workspace-member";
import { WorkspaceActor } from "@recount/kernel";
import {
  WorkspaceMemberServerOnlyCommandRpcs,
  WorkspaceMemberQueryRpcs,
} from "@recount/protocol/rpc/workspace-member";
import { Effect, Layer } from "effect";

import { FileUrls } from "#capabilities/file";
import { WorkspaceMemberQueries } from "#capabilities/workspace-member";
import { withWorkspaceExecution } from "#execution";

import { workspaceServerOnlyCommandRpcHandler } from "./workspace-server-only-command-rpc-handler.ts";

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

export const workspaceMemberRpcHandlersLayer = Layer.merge(
  WorkspaceMemberQueryRpcs.toLayer({
    "workspace-member/get-self": Effect.fn("Rpc.WorkspaceMember.getSelf")(
      function* () {
        const workspaceMemberQueries = yield* WorkspaceMemberQueries;

        const activeWorkspaceMember = yield* workspaceMemberQueries.getSelf;

        return yield* toWorkspaceMemberResponse(activeWorkspaceMember);
      },
      withWorkspaceExecution
    ),
    "workspace-member/list": Effect.fn("Rpc.WorkspaceMember.list")(
      function* () {
        const workspaceMemberQueries = yield* WorkspaceMemberQueries;

        const members = yield* workspaceMemberQueries.list;

        return yield* Effect.forEach(members, toWorkspaceMemberResponse, {
          concurrency: 1,
        });
      },
      withWorkspaceExecution
    ),
  }),
  WorkspaceMemberServerOnlyCommandRpcs.toLayer({
    "workspace-member/ChangeWorkspaceMemberRole":
      workspaceServerOnlyCommandRpcHandler,
    "workspace-member/LeaveWorkspace": workspaceServerOnlyCommandRpcHandler,
    "workspace-member/SuspendWorkspaceMember":
      workspaceServerOnlyCommandRpcHandler,
  })
);
