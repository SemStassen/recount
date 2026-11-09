import { WorkspaceMember } from "@recount/domain/workspace-member";
import { WorkspaceActor } from "@recount/kernel";
import { WorkspaceMemberRpcs } from "@recount/protocol/rpc/v1";
import { FileUrls } from "@recount/runtime-server/file";
import { WorkspaceMemberQueries } from "@recount/runtime-server/workspace-member";
import { Effect } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

const toWorkspaceMemberResponse = Effect.fnUntraced(function* <
  Member extends WorkspaceMember,
>(member: Member) {
  const workspaceActor = yield* WorkspaceActor;
  const fileUrls = yield* FileUrls;

  return {
    ...member,
    avatarUrl:
      member.avatarFileId === null
        ? null
        : fileUrls.make({
            workspaceId: workspaceActor.workspaceId,
            fileId: member.avatarFileId,
          }),
  };
});

export const workspaceMemberRpcHandlersLayer = WorkspaceMemberRpcs.toLayer({
  "v1/workspace-member/get-self": Effect.fn("Rpc.WorkspaceMember.getSelf")(
    function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;
      const workspaceActor = yield* WorkspaceActor;

      const member = yield* workspaceMemberQueries.getById(
        workspaceActor.workspaceMemberId
      );

      // Only an Active Member can act, so an Imported one reads as not being in the Workspace.
      if (!WorkspaceMember.guards.active(member)) {
        return yield* new HttpApiError.Forbidden();
      }

      return yield* toWorkspaceMemberResponse(member);
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "workspace-member/WorkspaceMemberNotFoundError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
    })
  ),
  "v1/workspace-member/list": Effect.fn("Rpc.WorkspaceMember.list")(
    function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;

      const members = yield* workspaceMemberQueries.list;

      return yield* Effect.forEach(members, toWorkspaceMemberResponse, {
        concurrency: "unbounded",
      });
    },
    withWorkspaceExecution
  ),
});
